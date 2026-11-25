import { commentIndex, escapeLatex, isEscaped, normalize } from './latex-utils.js';
import { latexToPlainText } from './latex-to-text.js';
import { BlockLayout, findBlocks, renderBlock } from './skill-blocks.js';
import { parseSections, SECTION_CMD_RE, SKILL_CONTAINERS } from './sections.js';

/**
 * A "skill line" is a line of the résumé holding a label and a list of items,
 * e.g. `\textbf{Languages}{: Java, Python, SQL} \\`. These are the places where
 * job keywords get injected.
 */
export interface SkillLine {
  id: string;
  /** inline: "Label: a, b, c" on one line. grid/list: a whole tabular/itemize block, one skill per cell/item. */
  kind: 'inline' | 'grid' | 'list';
  layout?: BlockLayout;
  label: string;
  lineNumber: number; // 1-based
  /** Absolute offsets of the list region inside the source. */
  start: number;
  end: number;
  separator: string;
  /** Items as LaTeX source. */
  items: string[];
  /** Items as plain text (what the ATS sees). */
  plainItems: string[];
}

/** Trailing marker on a content line: `\textbf{X}: a, b % ats: skills`. */
const MARKER_RE = /%\s*ats:\s*skills\b/i;
/** Marker alone on a line: applies to the next line or block. */
const STANDALONE_SKILLS_RE = /^\s*%\s*ats:\s*skills\s*$/i;
const BOLD_RE = /\\(?:textbf|textit|emph|textsc|underline)\s*\{([^{}]*)\}/;

function slug(text: string): string {
  return (
    normalize(text)
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'linha'
  );
}

/** Splits a list at top level (ignores separators inside {} and ()). */
function splitItems(list: string, sep: string): string[] {
  const items: string[] = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < list.length; i++) {
    const ch = list[i];
    if ((ch === '{' || ch === '(') && !isEscaped(list, i)) depth++;
    if ((ch === '}' || ch === ')') && !isEscaped(list, i)) depth--;
    if (depth === 0 && list.startsWith(sep, i) && !isEscaped(list, i)) {
      items.push(cur);
      cur = '';
      i += sep.length - 1;
      continue;
    }
    cur += ch;
  }
  items.push(cur);
  return items.map((s) => s.trim()).filter(Boolean);
}

function pickSeparator(list: string): string | null {
  const counts: [string, number][] = [',', ';', '\\textbar{}', '|', '$|$', '\\textbullet{}', '$\\cdot$'].map(
    (s) => [s, list.split(s).length - 1],
  );
  counts.sort((a, b) => b[1] - a[1]);
  return counts[0][1] > 0 ? counts[0][0] : null;
}

function joinItems(items: string[], sep: string): string {
  return items.join(sep === ',' || sep === ';' ? `${sep} ` : ` ${sep} `);
}

interface ParsedLine {
  label: string;
  listStart: number; // relative to line
  listEnd: number;
}

function parseLine(code: string, forced: boolean): ParsedLine | null {
  let label = '';
  let pos = -1;

  const bold = BOLD_RE.exec(code);
  if (bold) {
    label = bold[1];
    pos = bold.index + bold[0].length;
  } else {
    for (let i = 0; i < code.length; i++) {
      if ((code[i] === ':' || code[i] === '&') && !isEscaped(code, i)) {
        label = latexToPlainText(code.slice(0, i));
        pos = i + 1;
        break;
      }
    }
  }
  if (pos === -1) {
    if (!forced) return null;
    const item = /\\item\s*/.exec(code);
    pos = item ? item.index + item[0].length : 0;
    label = 'Skills';
  }

  let braced = false;
  const ws = () => {
    while (pos < code.length && /\s/.test(code[pos])) pos++;
  };
  ws();
  if (code[pos] === '{') {
    braced = true;
    pos++;
    ws();
  }
  if (code[pos] === ':' || code[pos] === '&') {
    pos++;
    ws();
  }
  const listStart = pos;

  let depth = 0;
  let listEnd = code.length;
  for (let i = listStart; i < code.length; i++) {
    const ch = code[i];
    if (ch === '\\' && code[i + 1] === '\\') {
      if (depth === 0) {
        listEnd = i;
        break;
      }
      i++;
      continue;
    }
    if (ch === '\\') {
      i++;
      continue;
    }
    if (ch === '{') depth++;
    if (ch === '}') {
      if (depth === 0) {
        listEnd = i;
        break;
      }
      depth--;
    }
  }
  if (!braced) {
    // unbraced lists end at the line end; nothing else to do
  }
  while (listEnd > listStart && /\s/.test(code[listEnd - 1])) listEnd--;

  label = latexToPlainText(label).replace(/[:\s]+$/, '').trim();
  if (listEnd <= listStart) return forced ? { label, listStart, listEnd: listStart } : null;
  return { label: label || 'Skills', listStart, listEnd };
}

export function detectSkillLines(source: string): SkillLine[] {
  const lines = source.split('\n');
  const result: Omit<SkillLine, 'id'>[] = [];
  // Skill containers come from the section map (auto-guessed or `% ats:` markers).
  const sections = parseSections(source).filter((s) => SKILL_CONTAINERS.has(s.type));
  // Standalone `% ats: skills` lines outside skill sections mark the next line or block.
  const forcedBlocks: { title: string; start: number; end: number }[] = [];
  let markNext = false;
  let offset = 0;

  lines.forEach((line, idx) => {
    const lineOffset = offset;
    offset += line.length + 1;

    const c = commentIndex(line);
    const code = c === -1 ? line : line.slice(0, c);
    if (STANDALONE_SKILLS_RE.test(line)) {
      markNext = true;
      return;
    }
    let forced = c !== -1 && MARKER_RE.test(line.slice(c));
    if (markNext && code.trim()) {
      markNext = false;
      // a marker right above a heading types the section (see parseSections), not a line
      if (SECTION_CMD_RE.test(code)) return;
      if (/\\begin\{/.test(code)) {
        if (!sections.some((s) => lineOffset >= s.start && lineOffset < s.end))
          forcedBlocks.push({ title: 'Skills', start: lineOffset, end: source.length });
        return;
      }
      forced = true;
    }

    const inSkills = sections.some((s) => lineOffset >= s.start && lineOffset < s.end);
    if (!inSkills && !forced) return;
    if (SECTION_CMD_RE.test(code) && !forced) return;
    if (/\\(begin|end)\{/.test(code) && !forced) return;

    const parsed = parseLine(code, forced);
    if (!parsed) return;
    const listText = code.slice(parsed.listStart, parsed.listEnd);
    const sep = pickSeparator(listText) ?? (forced || listText.trim() ? ',' : null);
    if (!sep) return;
    const items = splitItems(listText, sep);
    if (items.length < 2 && !forced && !/:/.test(code)) return;

    result.push({
      kind: 'inline',
      label: parsed.label,
      lineNumber: idx + 1,
      start: lineOffset + parsed.listStart,
      end: lineOffset + parsed.listEnd,
      separator: sep,
      items,
      plainItems: items.map((it) => latexToPlainText(it)),
    });
  });

  // Block lists (grids of bullets, itemize) in skill sections that had no inline lines inside them.
  for (const sec of [...sections, ...forcedBlocks]) {
    const blocks = findBlocks(source, sec.start, sec.end);
    // a forced marker only claims the first block after it
    for (const b of forcedBlocks.includes(sec as (typeof forcedBlocks)[number]) ? blocks.slice(0, 1) : blocks) {
      if (result.some((l) => l.start >= b.start && l.end <= b.end)) continue;
      result.push({
        kind: b.layout.type,
        layout: b.layout,
        label: sec.title || 'Skills',
        lineNumber: source.slice(0, b.start).split('\n').length,
        start: b.start,
        end: b.end,
        separator: '',
        items: b.items,
        plainItems: b.items.map((it) => latexToPlainText(it)),
      });
    }
  }

  result.sort((a, b) => a.start - b.start);
  const usedIds = new Map<string, number>();
  return result.map((l) => {
    const base = slug(l.label);
    const n = usedIds.get(base) ?? 0;
    usedIds.set(base, n + 1);
    return { ...l, id: n === 0 ? base : `${base}-${n + 1}` };
  });
}

function render(line: SkillLine, items: string[]): string {
  return line.layout ? renderBlock(line.layout, items) : joinItems(items, line.separator);
}

export type SkillOp =
  | { type: 'add'; lineId: string; value: string }
  | { type: 'remove'; lineId: string; value: string }
  | { type: 'set'; lineId: string; items: string[] }
  | { type: 'createLine'; label: string; items: string[] };

export class SkillOpError extends Error {}

function replaceRange(src: string, start: number, end: number, text: string): string {
  return src.slice(0, start) + text + src.slice(end);
}

function findLine(lines: SkillLine[], id: string): SkillLine {
  const line = lines.find((l) => l.id === id);
  if (!line) throw new SkillOpError(`Linha de skills "${id}" não encontrada.`);
  return line;
}

/** Items given by the client are plain text; escape unless they already look like LaTeX. */
function toLatexItem(value: string): string {
  const v = value.trim();
  return /\\[a-zA-Z&%$#_{}]/.test(v) ? v : escapeLatex(v);
}

function sameItem(a: string, b: string): boolean {
  return normalize(latexToPlainText(a)).trim() === normalize(latexToPlainText(b)).trim();
}

export function applySkillOp(source: string, op: SkillOp): string {
  const lines = detectSkillLines(source);

  if (op.type === 'createLine') {
    const template = lines.filter((l) => l.kind === 'inline').pop();
    if (!template) {
      throw new SkillOpError(
        lines.length
          ? 'Esta seção de skills é uma grade/lista: adicione os itens diretamente nela.'
          : 'Nenhuma linha de skills detectada para usar como modelo. Crie uma seção "Skills" ou marque uma linha com "% ats:skills".',
      );
    }
    const srcLines = source.split('\n');
    const raw = srcLines[template.lineNumber - 1];
    const lineStart = source.split('\n').slice(0, template.lineNumber - 1).join('\n').length + (template.lineNumber > 1 ? 1 : 0);
    const relStart = template.start - lineStart;
    const relEnd = template.end - lineStart;
    let prefix = raw.slice(0, relStart);
    const labelEsc = escapeLatex(op.label);
    const oldLabelIdx = prefix.lastIndexOf(escapeLatex(template.label));
    if (oldLabelIdx !== -1) {
      prefix = prefix.slice(0, oldLabelIdx) + labelEsc + prefix.slice(oldLabelIdx + escapeLatex(template.label).length);
    }
    const suffix = raw.slice(relEnd).replace(/%\s*ats:skills.*$/i, '').trimEnd() || raw.slice(relEnd);
    const newLine = prefix + joinItems(op.items.map(toLatexItem), template.separator) + suffix;
    srcLines.splice(template.lineNumber, 0, newLine);
    return srcLines.join('\n');
  }

  const line = findLine(lines, op.lineId);
  let items = [...line.items];

  if (op.type === 'add') {
    if (items.some((it) => sameItem(it, op.value))) return source;
    items.push(toLatexItem(op.value));
  } else if (op.type === 'remove') {
    items = items.filter((it) => !sameItem(it, op.value));
  } else {
    items = op.items.map(toLatexItem).filter(Boolean);
  }
  return replaceRange(source, line.start, line.end, render(line, items));
}

export function applySkillOps(source: string, ops: SkillOp[]): string {
  return ops.reduce((src, op) => applySkillOp(src, op), source);
}
