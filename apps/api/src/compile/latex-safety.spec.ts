import { assertSafeLatex, UnsafeLatexError } from './latex-safety.js';
import { SAMPLE_RESUME } from '../resumes/sample-resume.js';
import { ADMIN_RESUME } from '../__fixtures__/admin-resume.js';

const doc = (body: string, preamble = '') =>
  `\\documentclass{article}\n${preamble}\n\\begin{document}\n${body}\n\\end{document}`;
const blocked = (src: string) => expect(() => assertSafeLatex(src)).toThrow(UnsafeLatexError);

describe('assertSafeLatex', () => {
  it('accepts real résumés', () => {
    expect(() => assertSafeLatex(SAMPLE_RESUME)).not.toThrow();
    expect(() => assertSafeLatex(ADMIN_RESUME)).not.toThrow();
    expect(() =>
      assertSafeLatex(
        doc('\\input{secao-extra}', '\\usepackage[utf8]{inputenc}\n\\usepackage{xcolor, hyperref}\n\\input{glyphtounicode}'),
      ),
    ).not.toThrow();
  });

  it('blocks reading files by absolute or parent path', () => {
    blocked(doc('\\input{/etc/passwd}'));
    blocked(doc('\\input{C:/Windows/win.ini}'));
    blocked(doc('\\include{../segredo}'));
    blocked(doc('\\includegraphics[width=3cm]{/proc/self/environ}'));
    blocked(doc('\\lstinputlisting{/etc/hosts}'));
    blocked(doc('', '\\usepackage{../../x}'));
  });

  it('blocks the space-delimited \\input form and macro arguments', () => {
    blocked(doc('\\input /etc/passwd'));
    blocked(doc('\\def\\f{/etc/passwd}\\input{\\f}'));
    blocked(doc('\\newcommand{\\f}[1]{\\input{#1}}\\f{x}'));
  });

  it('blocks primitives that read files or forge command names', () => {
    blocked(doc('\\newread\\r\\openin\\r=/etc/passwd'));
    blocked(doc('\\csname input\\endcsname{x}'));
    blocked(doc('\\UseName{input}'));
    blocked(doc('\\scantokens{\\input{x}}'));
    blocked(doc('\\catcode`\\%=11'));
    blocked(doc('\\immediate\\write18{ls}'));
    blocked(doc('', '\\makeatletter\\@@input /etc/passwd'));
    blocked(doc('\\let\\x=\\input \\x{a}'));
  });

  it('ignores commented-out code and lists what was found', () => {
    expect(() => assertSafeLatex(doc('% \\input{/etc/passwd}'))).not.toThrow();
    expect(() => assertSafeLatex(doc('\\input{/etc/passwd}'))).toThrow(/\\input\{\/etc\/passwd\}/);
  });
});
