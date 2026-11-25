import { matchGroup, skipWs, stripComments } from './latex-utils.js';
import { latexToPlainText } from './latex-to-text.js';
import { maskComments } from './skill-blocks.js';
import { parseSections, Section } from './sections.js';
import { detectSkillLines } from './skill-lines.js';

/** One identified piece inside a section, for the "Estrutura" map. */
export interface StructureNode {
  kind: 'entry' | 'bullet' | 'skills';
  label: string;
  /** Secondary text (dates, place) for entries; item count for skills. */
  detail?: string;
  start: number;
  end: number;
  lineStart: number;
  lineEnd: number;
  children?: StructureNode[];
  /** Skill line id, for skills nodes. */
  skillLineId?: string;
}

export interface StructureSection extends Section {
  nodes: StructureNode[];
  /** Plain text of the whole section, as the ATS sees it. */
  plainText: string;
}

/** Heading-like commands of common templates (Jake's, moderncv, AltaCV…). */
const KNOWN_ENTRY_COMMANDS = new Set([
  'resumeSubheading',
  'resumeProjectHeading',
  'resumeSubSubheading',
  'cventry',
  'cvevent',
  'cvitem',
  'entry',
  'job',
  'school',
]);

/** Custom commands with 2+ arguments defined in the preamble are treated as entries. */
function entryCommands(source: string): Set<string> {
  const names = new Set(KNOWN_ENTRY_COMMANDS);
  const re = /\\(?:re)?newcommand\*?\s*\{?\\([a-zA-Z]+)\}?\s*\[(\d)\]/g;
  for (const m of stripComments(source).matchAll(re)) if (Number(m[2]) >= 2) names.add(m[1]);
  return names;
}

/** One-argument custom commands whose body uses \item (e.g. Jake's `\resumeItem{...}`) are bullets. */
function bulletCommands(source: string): string[] {
  const names: string[] = [];
  const code = stripComments(source);
  const re = /\\(?:re)?newcommand\*?\s*\{?\\([a-zA-Z]+)\}?\s*\[1\]\s*\{/g;
  for (const m of code.matchAll(re)) {
    const open = m.index + m[0].length - 1;
    if (/\\item\b/.test(code.slice(open, matchGroup(code, open)))) names.push(m[1]);
  }
  return names;
}

const lineOf =(src: string, offset: number) => src.slice(0, offset).split('\n').length;

function truncate(s: string, n = 90) {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
}

function findEntries(src: string, masked: string, sec: Section, commands: Set<string>): StructureNode[] {
  const nodes: StructureNode[] = [];
  const re = /\\([a-zA-Z]+)/g;
  re.lastIndex = sec.start;
  let m: RegExpExecArray | null;
  while ((m = re.exec(masked)) && m.index < sec.end) {
    if (!commands.has(m[1])) continue;
    const args: string[] = [];
    let i = m.index + m[0].length;
    for (;;) {
      const k = skipWs(masked, i);
      if (masked[k] !== '{') break;
      const close = matchGroup(masked, k);
      args.push(src.slice(k + 1, close));
      i = close + 1;
    }
    if (args.length < 2) continue;
    const plain = args.map((a) => truncate(latexToPlainText(a), 60)).filter((a) => a && !a.startsWith('•'));
    // headline = first arg; detail = the next short args (dates, role, place)
    const detail = plain
      .slice(1)
      .filter((a) => a.length <= 50)
      .join(' · ');
    nodes.push({
      kind: 'entry',
      label: plain[0] || m[1],
      detail: detail || undefined,
      start: m.index,
      end: i,
      lineStart: lineOf(src, m.index),
      lineEnd: lineOf(src, i),
      children: [],
    });
    re.lastIndex = m.index + m[0].length; // entries may contain bullets: keep scanning inside
  }
  return nodes;
}

function findBullets(src: string, masked: string, sec: Section, bulletCmds: string[]): StructureNode[] {
  const nodes: StructureNode[] = [];
  const re = bulletCmds.length
    ? new RegExp(`\\\\(?:item\\b\\s*(\\[[^\\]]*\\])?|(${bulletCmds.join('|')})\\b\\s*)`, 'g')
    : /\\item\b\s*(\[[^\]]*\])?/g;
  re.lastIndex = sec.start;
  let m: RegExpExecArray | null;
  while ((m = re.exec(masked)) && m.index < sec.end) {
    if (m[2] && masked[m.index + m[0].length] === '{') {
      // \resumeItem{text}
      const open = m.index + m[0].length;
      const close = matchGroup(masked, open);
      const text = latexToPlainText(src.slice(open + 1, close)).trim();
      if (text)
        nodes.push({ kind: 'bullet', label: truncate(text), start: m.index, end: close + 1, lineStart: lineOf(src, m.index), lineEnd: lineOf(src, close) });
      re.lastIndex = close + 1;
      continue;
    }
    if (m[2]) continue;
    const from = m.index + m[0].length;
    const nextItem = masked.slice(from, sec.end).search(/\\item\b|\\end\{(itemize|enumerate)\}|\\begin\{(itemize|enumerate)\}/);
    const end = nextItem === -1 ? sec.end : from + nextItem;
    const text = latexToPlainText(src.slice(from, end)).trim();
    if (!text) continue;
    let e = end;
    while (e > from && /\s/.test(src[e - 1])) e--;
    nodes.push({ kind: 'bullet', label: truncate(text), start: m.index, end: e, lineStart: lineOf(src, m.index), lineEnd: lineOf(src, e) });
  }
  return nodes;
}

export function parseStructure(source: string): StructureSection[] {
  const masked = maskComments(source);
  const commands = entryCommands(source);
  const bulletCmds = bulletCommands(source);
  const skillLines = detectSkillLines(source);

  return parseSections(source).map((sec) => {
    const skills: StructureNode[] = skillLines
      .filter((l) => l.start >= sec.start && l.end <= sec.end)
      .map((l) => ({
        kind: 'skills',
        label: l.label,
        detail: `${l.items.length} itens${l.kind === 'grid' ? ' · grade' : l.kind === 'list' ? ' · lista' : ''}`,
        start: l.start,
        end: l.end,
        lineStart: lineOf(source, l.start),
        lineEnd: lineOf(source, l.end),
        skillLineId: l.id,
      }));
    // e.g. Jake's `\item{ \textbf{Languages}: … }` wraps the skill lines: not a real bullet
    const inSkills = (n: StructureNode) => skills.some((s) => n.start < s.end && n.end > s.start);

    const entries = findEntries(source, masked, sec, commands);
    const bullets = findBullets(source, masked, sec, bulletCmds).filter((b) => !inSkills(b));

    // A bullet belongs to the entry that contains it, or else to the closest entry above it.
    const loose: StructureNode[] = [];
    for (const b of bullets) {
      const owner =
        entries.find((e) => b.start >= e.start && b.start < e.end) ??
        [...entries].reverse().find((e) => e.start < b.start);
      if (owner) owner.children!.push(b);
      else loose.push(b);
    }
    for (const e of entries) {
      const last = e.children!.at(-1);
      if (last && last.end > e.end) {
        e.end = last.end;
        e.lineEnd = last.lineEnd;
      }
    }

    const nodes = [...entries, ...loose, ...skills].sort((a, b) => a.start - b.start);
    return { ...sec, nodes, plainText: latexToPlainText(source.slice(sec.start, sec.end)) };
  });
}
