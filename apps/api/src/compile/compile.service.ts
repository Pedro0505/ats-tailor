import { Injectable, Logger } from '@nestjs/common';
import { execFile } from 'node:child_process';
import { accessSync, constants, existsSync } from 'node:fs';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assertSafeLatex } from './latex-safety.js';

interface Engine {
  name: string;
  /** Builds the command to compile `resume.tex` inside `dir`. */
  command: (dir: string) => { file: string; args: string[] };
}

export class CompileError extends Error {
  constructor(
    message: string,
    readonly log: string,
  ) {
    super(message);
  }
}

const ON_VERCEL = !!process.env.VERCEL;
/** Vercel functions are capped by `maxDuration` (vercel.json); stop a bit before it. */
const COMPILE_TIMEOUT = ON_VERCEL ? 50_000 : 300_000;

/**
 * Tectonic for Linux + a pre-downloaded package cache, produced at build time by
 * `scripts/vendor-tectonic.mjs` and shipped inside the Vercel function.
 */
const VENDOR_DIR = join(import.meta.dirname, '..', '..', 'vendor');
const BUNDLED_TECTONIC = join(VENDOR_DIR, 'tectonic', 'tectonic');
const BUNDLED_CACHE = join(VENDOR_DIR, 'tectonic-cache');

/**
 * Only what the compiler needs. The parent's variables (tokens, cloud credentials…) are not
 * passed on, so a document cannot reach them through the child's environment.
 */
function childEnv(cacheDir: string | null): NodeJS.ProcessEnv {
  const keep =
    process.platform === 'win32'
      ? ['PATH', 'Path', 'SystemRoot', 'TEMP', 'TMP', 'LOCALAPPDATA', 'USERPROFILE', 'APPDATA']
      : ['PATH', 'LANG'];
  const env: NodeJS.ProcessEnv = { HOME: tmpdir() };
  for (const k of keep) if (process.env[k]) env[k] = process.env[k];
  if (cacheDir) env.TECTONIC_CACHE_DIR = cacheDir;
  return env;
}

function run(file: string, args: string[], cwd: string, timeout: number, env?: NodeJS.ProcessEnv) {
  return new Promise<{ ok: boolean; output: string; timedOut: boolean }>((resolve) => {
    execFile(
      file,
      args,
      { cwd, timeout, env, maxBuffer: 20 * 1024 * 1024, windowsHide: true, killSignal: 'SIGKILL' },
      (err, stdout, stderr) =>
        resolve({ ok: !err, output: `${stdout}\n${stderr}`, timedOut: !!err && (err as { killed?: boolean }).killed === true }),
    );
  });
}

/**
 * Prepended to documents compiled with Tectonic (XeTeX):
 *  - pdfTeX-only primitives become no-ops (\pdfglyphtounicode, \pdfgentounicode);
 *  - typographic Unicode characters become LaTeX commands. Templates using
 *    `\usepackage[T1]{fontenc}` load 8-bit fonts, which XeTeX can only address up to U+00FF:
 *    accents work, but "—", "–", curly quotes, "•", "…" and "€" would silently vanish from the
 *    PDF. pdflatex's inputenc does this same mapping.
 */
const UNICODE_MAP: [number, string][] = [
  [0x2013, '\\textendash'],
  [0x2014, '\\textemdash'],
  [0x2018, '\\textquoteleft'],
  [0x2019, '\\textquoteright'],
  [0x201c, '\\textquotedblleft'],
  [0x201d, '\\textquotedblright'],
  [0x2022, '\\textbullet'],
  [0x2026, '\\textellipsis'],
  [0x20ac, '\\texteuro'],
];
export const XETEX_SHIM =
  String.raw`\ifdefined\pdfglyphtounicode\else\def\pdfglyphtounicode#1#2{}\fi` +
  String.raw`\ifdefined\pdfgentounicode\else\newcount\pdfgentounicode\fi` +
  String.raw`\def\atsUnicodeChar#1#2{\begingroup\lccode` + '`' + String.raw`\~=#1\relax\lowercase{\endgroup\def~}{#2}\catcode#1=13\relax}` +
  UNICODE_MAP.map(([code, cmd]) => String.raw`\atsUnicodeChar{"${code.toString(16).toUpperCase()}}{${cmd}}`).join('') +
  '\n';

const PDFLATEX_ARGS = ['-interaction=nonstopmode', '-halt-on-error', '-no-shell-escape', 'resume.tex'];

/** Known install locations on Windows when the binaries are not on PATH. */
const EXTRA_PATHS = [
  process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Programs', 'tectonic'),
  process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Programs', 'MiKTeX', 'miktex', 'bin', 'x64'),
  'C:\\Program Files\\MiKTeX\\miktex\\bin\\x64',
  'C:\\texlive\\2026\\bin\\windows',
  'C:\\texlive\\2025\\bin\\windows',
  'C:\\texlive\\2024\\bin\\windows',
].filter(Boolean) as string[];

function isExecutable(path: string) {
  try {
    accessSync(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

@Injectable()
export class CompileService {
  private readonly logger = new Logger(CompileService.name);
  private engine: Engine | null | undefined;
  private hint: string | null = null;
  private cacheDir: Promise<string | null> | null = null;

  private async resolveBinary(name: string): Promise<string | null> {
    if (name === 'tectonic') {
      if (process.env.TECTONIC_PATH && existsSync(process.env.TECTONIC_PATH)) return process.env.TECTONIC_PATH;
      if (isExecutable(BUNDLED_TECTONIC)) return BUNDLED_TECTONIC;
    }
    const probe = await run(name, ['--version'], tmpdir(), 15_000);
    if (probe.ok) return name;
    for (const dir of EXTRA_PATHS) {
      const full = join(dir, `${name}.exe`);
      if (existsSync(full)) return full;
    }
    return null;
  }

  /**
   * Where Tectonic keeps downloaded packages. The bundled cache is read-only inside a Vercel
   * function, so it is copied once per instance to /tmp (writable), where missing packages
   * can still be downloaded.
   */
  private tectonicCache(): Promise<string | null> {
    this.cacheDir ??= (async () => {
      if (process.env.TECTONIC_CACHE_DIR) return process.env.TECTONIC_CACHE_DIR;
      if (!existsSync(BUNDLED_CACHE)) return null; // local dev: Tectonic's default cache
      const target = join(tmpdir(), 'tectonic-cache');
      if (!existsSync(target)) {
        const t = Date.now();
        await cp(BUNDLED_CACHE, target, { recursive: true });
        this.logger.log(`Cache do Tectonic copiado para ${target} em ${Date.now() - t} ms`);
      }
      return target;
    })();
    return this.cacheDir;
  }

  /** Detects (once) the best available LaTeX engine. Override with LATEX_ENGINE. */
  async detect(force = false): Promise<Engine | null> {
    if (this.engine !== undefined && !force) return this.engine;
    const preferred = process.env.LATEX_ENGINE;
    this.hint = null;
    const candidates = preferred ? [preferred] : ON_VERCEL ? ['tectonic'] : ['tectonic', 'pdflatex', 'xelatex', 'docker'];

    for (const c of candidates) {
      if (c === 'docker') {
        const info = await run('docker', ['info', '--format', '{{.ServerVersion}}'], tmpdir(), 15_000);
        if (!info.ok) continue;
        const image = process.env.LATEX_DOCKER_IMAGE ?? 'texlive/texlive:latest';
        // Don't auto-pull a multi-GB image in the middle of a request.
        const hasImage = await run('docker', ['image', 'inspect', image], tmpdir(), 15_000);
        if (!hasImage.ok) {
          this.hint = `Docker encontrado, mas a imagem não está baixada. Rode: docker pull ${image}`;
          continue;
        }
        this.engine = {
          name: `docker (${image})`,
          command: (dir) => ({
            file: 'docker',
            args: ['run', '--rm', '--network', 'none', '-v', `${dir}:/work`, '-w', '/work', image, 'pdflatex', ...PDFLATEX_ARGS],
          }),
        };
        break;
      }
      const bin = await this.resolveBinary(c);
      if (!bin) continue;
      this.engine =
        c === 'tectonic'
          ? {
              name: 'tectonic',
              // --untrusted: no shell escape or other known-insecure features
              command: () => ({ file: bin, args: ['--untrusted', '--outdir', '.', 'resume.tex'] }),
            }
          : { name: c, command: () => ({ file: bin, args: PDFLATEX_ARGS }) };
      break;
    }
    this.engine ??= null;
    this.logger.log(`LaTeX engine: ${this.engine?.name ?? 'nenhum encontrado'}`);
    return this.engine;
  }

  async status() {
    const e = await this.detect(true);
    return {
      available: !!e,
      engine: e?.name ?? null,
      hint: e
        ? null
        : (this.hint ??
          'Instale um compilador LaTeX: Tectonic (recomendado, baixa pacotes sob demanda), MiKTeX ou TeX Live. Depois clique em "Verificar de novo".'),
    };
  }

  async compile(latex: string): Promise<Buffer> {
    // the server may compile documents from anyone: refuse file access outside the document
    if (process.env.LATEX_SAFE_MODE !== 'off') assertSafeLatex(latex);

    const engine = await this.detect();
    if (!engine) throw new CompileError(this.hint ?? 'Nenhum compilador LaTeX encontrado no servidor.', '');

    const isTectonic = engine.name === 'tectonic';
    const env = childEnv(isTectonic ? await this.tectonicCache() : null);
    const dir = await mkdtemp(join(tmpdir(), 'resume-'));
    try {
      // Tectonic runs XeTeX, which lacks pdfTeX's glyph-to-unicode primitives used by many résumé
      // templates. XeTeX already emits Unicode text, so they can safely be no-ops there.
      const source = isTectonic ? XETEX_SHIM + latex : latex;
      await writeFile(join(dir, 'resume.tex'), source, 'utf8');
      const { file, args } = engine.command(dir);
      let result = await run(file, args, dir, COMPILE_TIMEOUT, env);
      // second pass for pdflatex so references/layout settle
      if (result.ok && !isTectonic) result = await run(file, args, dir, COMPILE_TIMEOUT, env);
      if (result.timedOut) {
        throw new CompileError(
          `A compilação passou de ${COMPILE_TIMEOUT / 1000} s e foi interrompida. O documento pode ter um loop ou ` +
            'precisar de pacotes que ainda não estão no cache do servidor.',
          result.output.slice(-3000),
        );
      }
      const pdfPath = join(dir, 'resume.pdf');
      if (!existsSync(pdfPath)) {
        const raw = existsSync(join(dir, 'resume.log')) ? await readFile(join(dir, 'resume.log'), 'utf8') : result.output;
        // drop Tectonic's package-download chatter so the actual error is visible
        const log = raw
          .split('\n')
          .filter((l) => !/^\s*(note: )?downloading /.test(l))
          .join('\n');
        throw new CompileError('Falha ao compilar o LaTeX.', log.slice(-6000));
      }
      return await readFile(pdfPath);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
}
