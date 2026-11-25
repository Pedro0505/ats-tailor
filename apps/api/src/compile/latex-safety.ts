import { stripComments } from '../latex/latex-utils.js';

/**
 * Guard for compiling LaTeX written by other people on a shared server.
 *
 * TeX can read any file the process can (e.g. `\input{/etc/passwd}`), and Tectonic's
 * `--untrusted` flag does not prevent that. A résumé never needs files outside its own folder,
 * so this rejects:
 *   - file commands whose argument is not a plain file name (no `/`, `\`, `..`, macros);
 *   - the space-delimited `\input file` form;
 *   - primitives that read/write files or build command names dynamically, which could
 *     sneak a file command past the checks above (`\csname`, `\scantokens`, `\catcode`…).
 *
 * It is a defense-in-depth layer: the compiler also runs with a minimal environment and no
 * secrets on the server. Not a substitute for a real sandbox.
 */

export class UnsafeLatexError extends Error {}

/** Commands that read files, with how many leading `[opt]`/`{}` args to skip before the file name. */
const FILE_COMMANDS: Record<string, number> = {
  input: 0,
  include: 0,
  includeonly: 0,
  InputIfFileExists: 0,
  IfFileExists: 0,
  includegraphics: 0,
  includepdf: 0,
  lstinputlisting: 0,
  verbatiminput: 0,
  VerbatimInput: 0,
  inputminted: 1,
  import: 0,
  subimport: 0,
  usepackage: 0,
  RequirePackage: 0,
  documentclass: 0,
  LoadClass: 0,
  bibliography: 0,
  addbibresource: 0,
};

/** Never needed in a résumé, and each can read/write files or forge command names. */
const FORBIDDEN = [
  'openin',
  'openout',
  'read',
  'readline',
  'closein',
  'write18',
  'csname',
  'UseName',
  '@nameuse',
  'scantokens',
  'catcode',
  'primitive',
  'pdfprimitive',
  'directlua',
  'luaexec',
  'ExplSyntaxOn',
  '@@input',
  '@input',
  '@iinput',
  '@inputcheck',
  'input@path',
  'everyeof',
  'pdffiledump',
  'filecontents',
];

/** Plain file names only, optionally a comma list (packages): letters, digits, `.`, `-`, `_`. */
const SAFE_NAME = /^\s*[A-Za-z0-9_.-]+(\s*,\s*[A-Za-z0-9_.-]+)*\s*$/;

function readGroup(src: string, i: number, open: string, close: string): { text: string; end: number } | null {
  if (src[i] !== open) return null;
  let depth = 0;
  for (let j = i; j < src.length; j++) {
    if (src[j] === '\\') {
      j++;
      continue;
    }
    if (src[j] === open) depth++;
    else if (src[j] === close && --depth === 0) return { text: src.slice(i + 1, j), end: j + 1 };
  }
  return null;
}

const skipWs = (s: string, i: number) => {
  while (i < s.length && /\s/.test(s[i])) i++;
  return i;
};

export function assertSafeLatex(latex: string): void {
  // `%` comments are ignored by TeX unless catcodes change, which is forbidden below
  const code = stripComments(latex);
  const problems: string[] = [];

  for (const m of code.matchAll(/\\([A-Za-z@]+)/g)) {
    const name = m[1];
    const at = m.index + m[0].length;

    if (FORBIDDEN.includes(name) || (name === 'write' && /^\s*18/.test(code.slice(at, at + 6)))) {
      problems.push(`\\${name}${name === 'write' ? '18' : ''}`);
      continue;
    }
    if (!(name in FILE_COMMANDS)) continue;

    let i = skipWs(code, at);
    // skip starred variants and [options]
    if (code[i] === '*') i = skipWs(code, i + 1);
    while (code[i] === '[') {
      const g = readGroup(code, i, '[', ']');
      if (!g) break;
      i = skipWs(code, g.end);
    }
    for (let n = 0; n < FILE_COMMANDS[name]; n++) {
      const g = readGroup(code, i, '{', '}');
      if (!g) break;
      i = skipWs(code, g.end);
    }
    const arg = readGroup(code, i, '{', '}');
    // inside \newcommand bodies, "#1" placeholders would hide the real file name: reject too
    if (!arg || !SAFE_NAME.test(arg.text) || arg.text.includes('..')) {
      const shown = arg ? `{${arg.text.slice(0, 40)}}` : code.slice(i, i + 20).split('\n')[0];
      problems.push(`\\${name}${shown}`);
    }
  }

  // aliasing a file command (\let\x=\input) would bypass the argument check
  const alias = /\\(?:let|futurelet|NewCommandCopy|LetLtxMacro|global\s*\\let)\s*\\?[A-Za-z@]*\s*=?\s*\\(input|include|InputIfFileExists|IfFileExists|includegraphics)\b/;
  const a = alias.exec(code);
  if (a) problems.push(a[0].slice(0, 40));

  if (problems.length) {
    const unique = [...new Set(problems)].slice(0, 5);
    throw new UnsafeLatexError(
      `Por segurança, o servidor não compila LaTeX que leia arquivos fora do documento ou monte comandos ` +
        `dinamicamente. Encontrado: ${unique.join(', ')}. Use só nomes simples de arquivo (ex.: \\input{glyphtounicode}) ` +
        `ou compile localmente / no Overleaf.`,
    );
  }
}
