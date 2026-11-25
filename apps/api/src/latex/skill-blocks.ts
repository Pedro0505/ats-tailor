import { commentIndex, isEscaped, matchGroup, skipWs } from './latex-utils.js';

/**
 * Block-shaped skill lists: a whole environment where each cell/item is one skill.
 *
 *   grid:  \begin{tabularx}{\textwidth}{X X}  \textbullet\ A & \textbullet\ B \\ ... \end{tabularx}
 *   list:  \begin{itemize}  \item A  \item B ... \end{itemize}
 *
 * The layout (bullet prefix, column count, whitespace between cells and rows) is captured
 * from the original so the block can be rewritten in the same style.
 */
export interface GridLayout {
  type: 'grid';
  columns: number;
  prefix: string;
  /** Text between two cells of a row, e.g. " &\n". */
  cellSep: string;
  /** Row terminator, e.g. " \\\\". */
  rowEnd: string;
  /** Whitespace between rows, e.g. "\n\n". */
  rowGap: string;
}

export interface ListLayout {
  type: 'list';
  /** Text between the end of an item and the next `\item`, e.g. "\n    ". */
  itemSep: string;
}

export type BlockLayout = GridLayout | ListLayout;

export interface Block {
  start: number;
  end: number;
  items: string[];
  layout: BlockLayout;
}

/** Replaces comments with spaces, keeping offsets intact. */
export function maskComments(src: string): string {
  return src
    .split('\n')
    .map((line) => {
      const c = commentIndex(line);
      return c === -1 ? line : line.slice(0, c) + ' '.repeat(line.length - c);
    })
    .join('\n');
}

const RULE_ONLY = /^(\\(hline|toprule|midrule|bottomrule|cline\{[^}]*\}|vspace\{[^}]*\})\s*)*$/;
const PREFIX_RE = /^(\\textbullet\\?\s?(\{\})?\s*|\$\\bullet\$\s*|\\textendash\\?\s?(\{\})?\s*|•\s*|--?\s+)/;

interface Span {
  start: number;
  end: number;
}

function trimSpan(src: string, s: Span): Span {
  let { start, end } = s;
  while (start < end && /\s/.test(src[start])) start++;
  while (end > start && /\s/.test(src[end - 1])) end--;
  return { start, end };
}

/** Splits a tabular body into rows of cell spans (absolute offsets). */
function splitGrid(masked: string, start: number, end: number): { cells: Span[]; rowEnd: Span | null }[] {
  const rows: { cells: Span[]; rowEnd: Span | null }[] = [];
  let cells: Span[] = [];
  let cellStart = start;
  let depth = 0;
  for (let i = start; i < end; i++) {
    const ch = masked[i];
    if (ch === '\\' && masked[i + 1] === '\\' && depth === 0) {
      cells.push({ start: cellStart, end: i });
      let j = i + 2;
      const k = skipWs(masked, j);
      if (masked[k] === '[') j = matchGroup(masked, k, '[', ']') + 1;
      rows.push({ cells, rowEnd: { start: i, end: j } });
      cells = [];
      cellStart = j;
      i = j - 1;
      continue;
    }
    if (ch === '\\') {
      i++;
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}') depth--;
    else if (ch === '&' && depth === 0 && !isEscaped(masked, i)) {
      cells.push({ start: cellStart, end: i });
      cellStart = i + 1;
    }
  }
  cells.push({ start: cellStart, end });
  rows.push({ cells, rowEnd: null });
  return rows;
}

function parseGrid(src: string, masked: string, bodyStart: number, bodyEnd: number): Block | null {
  const rows = splitGrid(masked, bodyStart, bodyEnd)
    .map((r) => ({ ...r, cells: r.cells.map((c) => trimSpan(src, c)) }))
    .filter((r) => r.cells.some((c) => !RULE_ONLY.test(src.slice(c.start, c.end))));
  if (!rows.length) return null;

  const cells = rows.flatMap((r) => r.cells).filter((c) => c.end > c.start);
  if (cells.length < 2) return null;
  const raw = cells.map((c) => src.slice(c.start, c.end));
  // A grid whose cells hold comma lists is a "label & items" table, handled as inline lines.
  if (raw.some((t) => /,/.test(t) && /\\textbf|:/.test(t))) return null;

  const prefixMatch = PREFIX_RE.exec(raw[0]);
  const prefix = prefixMatch && raw.filter((t) => t.startsWith(prefixMatch[0].trim())).length >= raw.length / 2 ? prefixMatch[0] : '';
  const items = raw.map((t) => (prefix ? t.replace(PREFIX_RE, '') : t).trim()).filter(Boolean);

  const first = rows[0];
  const columns = Math.max(...rows.map((r) => r.cells.length));
  const cellSep = first.cells.length > 1 ? src.slice(first.cells[0].end, first.cells[1].start) : ' & ';
  const lastCell = first.cells[first.cells.length - 1];
  const rowEnd = first.rowEnd ? src.slice(lastCell.end, first.rowEnd.end) : ' \\\\';
  const rowGap = rows.length > 1 && first.rowEnd ? src.slice(first.rowEnd.end, rows[1].cells[0].start) : '\n';

  const lastRow = rows[rows.length - 1];
  const end = lastRow.rowEnd ? lastRow.rowEnd.end : lastRow.cells[lastRow.cells.length - 1].end;
  return {
    start: rows[0].cells[0].start,
    end,
    items,
    layout: { type: 'grid', columns, prefix, cellSep, rowEnd, rowGap },
  };
}

function parseList(src: string, masked: string, bodyStart: number, bodyEnd: number): Block | null {
  const re = /\\item\b\s*/g;
  re.lastIndex = bodyStart;
  const marks: { at: number; content: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(masked)) && m.index < bodyEnd) marks.push({ at: m.index, content: m.index + m[0].length });
  if (marks.length < 2) return null;

  const spans = marks.map((mk, i) => trimSpan(src, { start: mk.content, end: i + 1 < marks.length ? marks[i + 1].at : bodyEnd }));
  const items = spans.map((s) => src.slice(s.start, s.end));
  // nested environments or "Label: a, b" items are not one-skill-per-item lists
  if (items.some((t) => /\\begin\{|\\end\{/.test(t))) return null;
  if (items.filter((t) => /:\s*\S+\s*,/.test(t)).length >= items.length / 2) return null;

  return {
    start: marks[0].at,
    end: spans[spans.length - 1].end,
    items,
    layout: { type: 'list', itemSep: src.slice(spans[0].end, marks[1].at) },
  };
}

const BLOCK_ENV_RE = /\\begin\{(tabularx|tabular\*?|tabulary|longtable|itemize|enumerate)\}/g;

/** Finds grid/list blocks between `from` and `to`. */
export function findBlocks(src: string, from: number, to: number): Block[] {
  const masked = maskComments(src);
  const blocks: Block[] = [];
  BLOCK_ENV_RE.lastIndex = from;
  let m: RegExpExecArray | null;
  while ((m = BLOCK_ENV_RE.exec(masked)) && m.index < to) {
    const env = m[1];
    let bodyStart = m.index + m[0].length;
    // skip [pos] {width} {colspec} / [options]
    for (;;) {
      const k = skipWs(masked, bodyStart);
      if (masked[k] === '[') bodyStart = matchGroup(masked, k, '[', ']') + 1;
      else if (masked[k] === '{' && env !== 'itemize' && env !== 'enumerate') bodyStart = matchGroup(masked, k) + 1;
      else break;
    }
    const endTag = `\\end{${env}}`;
    const bodyEnd = masked.indexOf(endTag, bodyStart);
    if (bodyEnd === -1 || bodyEnd > to) continue;
    const block =
      env === 'itemize' || env === 'enumerate'
        ? parseList(src, masked, bodyStart, bodyEnd)
        : parseGrid(src, masked, bodyStart, bodyEnd);
    if (block) blocks.push(block);
    BLOCK_ENV_RE.lastIndex = bodyEnd + endTag.length;
  }
  return blocks;
}

export function renderBlock(layout: BlockLayout, items: string[]): string {
  if (layout.type === 'list') return items.map((it, i) => (i === 0 ? '\\item ' : `${layout.itemSep}\\item `) + it).join('');
  const rows: string[] = [];
  for (let i = 0; i < items.length; i += layout.columns) {
    const cells = items.slice(i, i + layout.columns).map((it) => layout.prefix + it);
    rows.push(cells.join(layout.cellSep) + layout.rowEnd);
  }
  return rows.join(layout.rowGap);
}
