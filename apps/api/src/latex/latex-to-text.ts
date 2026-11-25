import { matchGroup, skipWs, stripComments } from './latex-utils.js';

/**
 * Commands whose arguments are layout/config only and must not show up as text.
 * Value = number of mandatory `{}` arguments to drop.
 */
const DROP_ARGS: Record<string, number> = {
  vspace: 1,
  hspace: 1,
  setlength: 2,
  addtolength: 2,
  label: 1,
  includegraphics: 1,
  fontsize: 2,
  color: 1,
  definecolor: 3,
  titleformat: 2,
  titlespacing: 1,
  newcommand: 2,
  renewcommand: 2,
  usepackage: 1,
  documentclass: 1,
  pagestyle: 1,
  thispagestyle: 1,
  geometry: 1,
  extracolsep: 1,
  pdfgentounicode: 0,
  input: 1,
  raisebox: 1,
  rule: 2,
  fa: 0,
};

/** Environments whose `\begin{env}` is followed by layout args (colspec, width…). */
const ENV_WITH_LAYOUT_ARGS = new Set([
  'tabular',
  'tabular*',
  'tabularx',
  'array',
  'minipage',
  'multicols',
  'itemize',
  'enumerate',
  'description',
  'center',
]);

/** Single-char escapes: \& \% \$ \# \_ \{ \} */
const CHAR_ESCAPES = new Set(['&', '%', '$', '#', '_', '{', '}', ' ', ',', ';', '!']);

const NAMED_SYMBOLS: Record<string, string> = {
  textbar: '|',
  textbullet: '•',
  cdot: '·',
  textendash: '–',
  textemdash: '—',
  textasciitilde: '~',
  textasciicircum: '^',
  textbackslash: '\\',
  LaTeX: 'LaTeX',
  TeX: 'TeX',
  ldots: '…',
  dots: '…',
  quad: ' ',
  qquad: ' ',
  newline: '\n',
  linebreak: '\n',
  par: '\n',
  item: '\n• ',
};

/**
 * Converts LaTeX source into the plain text an ATS would most likely extract
 * from the compiled PDF. Not a full TeX interpreter — a pragmatic approximation.
 */
export function latexToPlainText(source: string): string {
  let src = stripComments(source);
  const begin = src.indexOf('\\begin{document}');
  if (begin !== -1) {
    const end = src.indexOf('\\end{document}');
    src = src.slice(begin + '\\begin{document}'.length, end === -1 ? undefined : end);
  }

  let out = '';
  let i = 0;
  while (i < src.length) {
    const ch = src[i];

    if (ch === '\\') {
      const next = src[i + 1] ?? '';
      if (next === '\\') {
        out += '\n';
        i += 2;
        // \\[4pt]
        if (src[i] === '[') i = matchGroup(src, i, '[', ']') + 1;
        continue;
      }
      if (CHAR_ESCAPES.has(next)) {
        out += next === ',' || next === ';' || next === '!' ? ' ' : next;
        i += 2;
        continue;
      }
      // command name
      let j = i + 1;
      while (j < src.length && /[a-zA-Z]/.test(src[j])) j++;
      if (src[j] === '*') j++;
      const name = src.slice(i + 1, j).replace('*', '');
      i = j;

      if (name === 'begin' || name === 'end') {
        i = skipWs(src, i);
        let env = '';
        if (src[i] === '{') {
          const close = matchGroup(src, i);
          env = src.slice(i + 1, close);
          i = close + 1;
        }
        if (name === 'begin' && ENV_WITH_LAYOUT_ARGS.has(env)) {
          // drop following [opts] and {args} directly attached
          for (;;) {
            const k = skipWs(src, i);
            if (src[k] === '[') i = matchGroup(src, k, '[', ']') + 1;
            else if (src[k] === '{' && env !== 'itemize' && env !== 'center') i = matchGroup(src, k) + 1;
            else break;
          }
        }
        out += '\n';
        continue;
      }

      if (name in NAMED_SYMBOLS) {
        out += NAMED_SYMBOLS[name];
        if (src[i] === '{' && src[i + 1] === '}') i += 2;
        continue;
      }

      if (name === 'href') {
        // \href{url}{text} -> text
        i = skipWs(src, i);
        if (src[i] === '{') i = matchGroup(src, i) + 1;
        continue; // text group gets processed normally
      }

      if (name === 'textcolor') {
        i = skipWs(src, i);
        if (src[i] === '{') i = matchGroup(src, i) + 1;
        continue;
      }

      if (name in DROP_ARGS) {
        let k = skipWs(src, i);
        if (src[k] === '[') k = matchGroup(src, k, '[', ']') + 1;
        for (let n = 0; n < DROP_ARGS[name]; n++) {
          k = skipWs(src, k);
          if (src[k] === '{') k = matchGroup(src, k) + 1;
          else break;
        }
        i = k;
        continue;
      }

      // Icon fonts (\faGithub, \faEnvelope …) produce no useful text
      if (/^fa[A-Z]/.test(name)) continue;

      // Generic command: drop name and [optional] args, keep {content}
      if (src[i] === '[') i = matchGroup(src, i, '[', ']') + 1;
      continue;
    }

    if (ch === '{') {
      i++;
      continue;
    }
    if (ch === '}') {
      out += ' ';
      i++;
      continue;
    }
    if (ch === '~') {
      out += ' ';
      i++;
      continue;
    }
    if (ch === '&') {
      out += '  ';
      i++;
      continue;
    }
    if (ch === '$') {
      i++;
      continue;
    }
    if (ch === '-' && src[i + 1] === '-') {
      out += src[i + 2] === '-' ? '—' : '–';
      i += src[i + 2] === '-' ? 3 : 2;
      continue;
    }
    out += ch;
    i++;
  }

  return out
    .split('\n')
    .map((l) => l.replace(/[ \t]+/g, ' ').trim())
    .filter((l, idx, arr) => l !== '' || (idx > 0 && arr[idx - 1] !== ''))
    .join('\n')
    .replace(/^•\s*$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
