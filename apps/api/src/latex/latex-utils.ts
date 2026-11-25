/** Low-level helpers for scanning LaTeX source. */

/** True when the char at `i` is preceded by an odd number of backslashes. */
export function isEscaped(s: string, i: number): boolean {
  let n = 0;
  for (let j = i - 1; j >= 0 && s[j] === '\\'; j--) n++;
  return n % 2 === 1;
}

/** Index of the first unescaped `%` in a line, or -1. */
export function commentIndex(line: string): number {
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '%' && !isEscaped(line, i)) return i;
  }
  return -1;
}

export function stripComments(src: string): string {
  return src
    .split('\n')
    .map((line) => {
      const c = commentIndex(line);
      return c === -1 ? line : line.slice(0, c);
    })
    .join('\n');
}

/**
 * Given `s[i] === open`, returns the index of the matching close char
 * (or s.length - 1 when unbalanced).
 */
export function matchGroup(s: string, i: number, open = '{', close = '}'): number {
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    const ch = s[j];
    if (ch === '\\') {
      j++;
      continue;
    }
    if (ch === open) depth++;
    else if (ch === close) {
      depth--;
      if (depth === 0) return j;
    }
  }
  return s.length - 1;
}

/** Skips whitespace starting at i. */
export function skipWs(s: string, i: number): number {
  while (i < s.length && (s[i] === ' ' || s[i] === '\t' || s[i] === '\r' || s[i] === '\n')) i++;
  return i;
}

const LATEX_ESCAPES: Record<string, string> = {
  '\\': '\\textbackslash{}',
  '&': '\\&',
  '%': '\\%',
  $: '\\$',
  '#': '\\#',
  _: '\\_',
  '{': '\\{',
  '}': '\\}',
  '~': '\\textasciitilde{}',
  '^': '\\textasciicircum{}',
};

/** Escapes a plain-text value so it can be safely inserted in LaTeX. */
export function escapeLatex(text: string): string {
  return text.replace(/[\\&%$#_{}~^]/g, (c) => LATEX_ESCAPES[c]);
}

/** Lowercase + strip accents, for comparisons. */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}
