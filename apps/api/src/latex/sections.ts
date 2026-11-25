import { commentIndex, normalize } from './latex-utils.js';
import { latexToPlainText } from './latex-to-text.js';

/**
 * Résumé sections and their meaning. Types are guessed from the title and can be fixed
 * by hand with a LaTeX comment right above the heading (invisible in the PDF):
 *
 *   % ats: experience
 *   \section*{Onde trabalhei}
 */
export const SECTION_TYPES = [
  'header',
  'summary',
  'experience',
  'education',
  'skills',
  'languages',
  'projects',
  'certifications',
  'other',
] as const;
export type SectionType = (typeof SECTION_TYPES)[number];

/** Section types whose lists are keyword targets (skill lines / grids). */
export const SKILL_CONTAINERS: ReadonlySet<SectionType> = new Set(['skills', 'languages']);

export interface Section {
  id: string;
  title: string;
  type: SectionType;
  /** auto = guessed from the title; manual = set by a `% ats:` marker. */
  origin: 'auto' | 'manual';
  /** Absolute range: from the heading line start to the next heading (exclusive). */
  start: number;
  end: number;
  /** 1-based lines. */
  lineStart: number;
  lineEnd: number;
  /** 1-based line of the `% ats:` marker, when there is one. */
  markerLine?: number;
}

export const SECTION_CMD_RE = /\\([a-zA-Z]*section)\*?\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/;
/** `% ats: experience` / `%ats:skills` alone on a line. */
const STANDALONE_MARKER_RE = /^\s*%\s*ats:\s*([a-z-]+)\s*$/i;

const AUTO_RULES: [SectionType, RegExp][] = [
  ['languages', /^(idiomas?|l[ií]nguas?( estrangeiras?)?|languages?)$/i],
  ['summary', /resumo|sum[aá]rio|summary|perfil|profile|objetivo|objective|sobre( mim)?|about/i],
  ['experience', /experi[eê]ncia|experience|hist[oó]rico profissional|employment|work history|trajet[oó]ria|atua[cç][aã]o profissional/i],
  ['education', /forma[cç][aã]o|educa[cç][aã]o|education|escolaridade|acad[eê]mic/i],
  ['skills', /skill|habilidade|compet[eê]ncia|tecnolog|technolog|tools|ferramenta|stack|conhecimento|qualifica/i],
  ['projects', /projeto|project|portf[oó]lio/i],
  ['certifications', /certifica|cursos?\b|courses?|treinamento|training|licen[cs]/i],
];

export function guessSectionType(title: string): SectionType {
  const t = title.trim();
  return AUTO_RULES.find(([, re]) => re.test(t))?.[0] ?? 'other';
}

function isSectionType(v: string): v is SectionType {
  return (SECTION_TYPES as readonly string[]).includes(v);
}

function slug(text: string): string {
  return normalize(text).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'secao';
}

export function parseSections(source: string): Section[] {
  const lines = source.split('\n');
  const sections: Section[] = [];
  const hasDocument = source.includes('\\begin{document}');
  let inDocument = !hasDocument;
  let offset = 0;
  // a standalone marker waiting for the next heading (only blank/comment lines may sit in between)
  let pending: { type: SectionType; line: number } | null = null;

  const close = (at: number, line: number) => {
    const last = sections[sections.length - 1];
    if (last && last.end === -1) {
      last.end = at;
      last.lineEnd = line;
    }
  };

  lines.forEach((line, idx) => {
    const lineOffset = offset;
    offset += line.length + 1;
    const lineNo = idx + 1;
    const c = commentIndex(line);
    const code = c === -1 ? line : line.slice(0, c);

    if (!inDocument) {
      if (code.includes('\\begin{document}')) {
        inDocument = true;
        sections.push({
          id: 'cabecalho',
          title: 'Cabeçalho',
          type: 'header',
          origin: 'auto',
          start: offset,
          end: -1,
          lineStart: lineNo + 1,
          lineEnd: -1,
        });
      }
      return;
    }
    if (code.includes('\\end{document}')) {
      close(lineOffset, lineNo - 1);
      inDocument = false;
      return;
    }

    const marker = STANDALONE_MARKER_RE.exec(line);
    if (marker) {
      const t = marker[1].toLowerCase();
      pending = isSectionType(t) ? { type: t, line: lineNo } : null;
      return;
    }

    const sec = SECTION_CMD_RE.exec(code);
    if (sec) {
      // the pending marker belongs to this heading; its line is part of this section
      const startLine = pending ? pending.line : lineNo;
      const startOffset = pending ? lines.slice(0, pending.line - 1).join('\n').length + (pending.line > 1 ? 1 : 0) : lineOffset;
      close(startOffset, startLine - 1);
      const title = latexToPlainText(sec[2]).trim() || 'Sem título';
      const trailing = c === -1 ? null : /ats:\s*([a-z-]+)/i.exec(line.slice(c))?.[1]?.toLowerCase();
      const manual = pending?.type ?? (trailing && isSectionType(trailing) ? trailing : null);
      sections.push({
        id: '',
        title,
        type: manual ?? guessSectionType(title),
        origin: manual ? 'manual' : 'auto',
        start: startOffset,
        end: -1,
        lineStart: startLine,
        lineEnd: -1,
        markerLine: pending?.line ?? (manual ? lineNo : undefined),
      });
      pending = null;
      return;
    }
    // any real content cancels a pending marker
    if (code.trim()) pending = null;
  });
  close(source.length, lines.length);

  // drop an empty header (document starting directly with a section)
  const header = sections[0];
  if (header?.type === 'header' && !latexToPlainText(source.slice(header.start, header.end)).trim()) sections.shift();

  const used = new Map<string, number>();
  for (const s of sections) {
    if (s.id) continue;
    const base = slug(s.title);
    const n = used.get(base) ?? 0;
    used.set(base, n + 1);
    s.id = n === 0 ? base : `${base}-${n + 1}`;
  }
  return sections;
}

/** Sets (or clears, with `null`) the manual type of a section by writing its `% ats:` marker. */
export function setSectionType(source: string, sectionId: string, type: SectionType | null): string {
  const section = parseSections(source).find((s) => s.id === sectionId);
  if (!section) throw new Error(`Seção "${sectionId}" não encontrada.`);
  if (section.type === 'header') throw new Error('O cabeçalho não pode ser reclassificado.');
  const lines = source.split('\n');

  if (section.markerLine !== undefined && STANDALONE_MARKER_RE.test(lines[section.markerLine - 1])) {
    if (type === null) lines.splice(section.markerLine - 1, 1);
    else lines[section.markerLine - 1] = lines[section.markerLine - 1].replace(/(ats:\s*)[a-z-]+/i, `$1${type}`);
    return lines.join('\n');
  }
  if (section.markerLine !== undefined) {
    // trailing marker on the heading line
    const i = section.markerLine - 1;
    lines[i] = type === null ? lines[i].replace(/\s*%\s*ats:\s*[a-z-]+.*$/i, '') : lines[i].replace(/(ats:\s*)[a-z-]+/i, `$1${type}`);
    return lines.join('\n');
  }
  if (type === null) return source;
  const heading = lines[section.lineStart - 1];
  const indent = /^\s*/.exec(heading)?.[0] ?? '';
  lines.splice(section.lineStart - 1, 0, `${indent}% ats: ${type}`);
  return lines.join('\n');
}

/** Writes markers for every auto-detected section, making the guesses explicit and editable. */
export function pinAllSectionTypes(source: string): string {
  let out = source;
  for (;;) {
    const next = parseSections(out).find((s) => s.origin === 'auto' && s.type !== 'header');
    if (!next) return out;
    out = setSectionType(out, next.id, next.type);
  }
}
