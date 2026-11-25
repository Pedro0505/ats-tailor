import { ADMIN_RESUME } from '../__fixtures__/admin-resume.js';
import { SAMPLE_RESUME } from '../resumes/sample-resume.js';
import { analyze } from '../ats/ats-analyzer.js';
import { parseSections, pinAllSectionTypes, setSectionType } from './sections.js';
import { parseStructure } from './structure.js';
import { detectSkillLines } from './skill-lines.js';

const types = (src: string) => parseSections(src).map((s) => [s.title, s.type, s.origin]);

describe('parseSections', () => {
  it('guesses section types from titles', () => {
    expect(types(ADMIN_RESUME)).toEqual([
      ['Cabeçalho', 'header', 'auto'],
      ['Resumo Profissional', 'summary', 'auto'],
      ['Experiência Profissional', 'experience', 'auto'],
      ['Competências', 'skills', 'auto'],
      ['Informações Adicionais', 'other', 'auto'],
    ]);
  });

  it('a "% ats:" marker above the heading overrides the guess', () => {
    const src = ADMIN_RESUME.replace('\\section*{Informações Adicionais}', '% ats: skills\n\\section*{Informações Adicionais}');
    expect(types(src).at(-1)).toEqual(['Informações Adicionais', 'skills', 'manual']);
    // …and that section's itemize now becomes a skill list
    expect(detectSkillLines(src).map((l) => [l.label, l.kind])).toEqual([
      ['Competências', 'grid'],
      ['Informações Adicionais', 'list'],
    ]);
  });

  it('a title the guesser does not know can be classified by hand', () => {
    const src = '\\begin{document}\n% ats: experience\n\\section{Onde trabalhei}\nAlgo\n\\section{Coisas que sei}\n\\textbf{Dev}: Java, Go\n\\end{document}';
    expect(types(src)).toEqual([
      ['Onde trabalhei', 'experience', 'manual'],
      ['Coisas que sei', 'other', 'auto'],
    ]);
    expect(detectSkillLines(src)).toEqual([]);
    const fixed = setSectionType(src, 'coisas-que-sei', 'skills');
    expect(fixed).toContain('% ats: skills\n\\section{Coisas que sei}');
    expect(detectSkillLines(fixed).map((l) => l.items)).toEqual([['Java', 'Go']]);
  });

  it('setSectionType updates and removes markers', () => {
    const marked = setSectionType(ADMIN_RESUME, 'informacoes-adicionais', 'certifications');
    expect(marked).toContain('% ats: certifications\n\\section*{Informações Adicionais}');
    const changed = setSectionType(marked, 'informacoes-adicionais', 'other');
    expect(changed).toContain('% ats: other\n\\section*{Informações Adicionais}');
    expect(setSectionType(changed, 'informacoes-adicionais', null)).toBe(ADMIN_RESUME);
  });

  it('pinAllSectionTypes writes every guess as a marker, and is idempotent', () => {
    const pinned = pinAllSectionTypes(ADMIN_RESUME);
    expect(pinned.match(/% ats: /g)).toHaveLength(4);
    expect(pinned).toContain('% ats: summary\n\\section*{Resumo Profissional}');
    expect(types(pinned).slice(1).every(([, , origin]) => origin === 'manual')).toBe(true);
    expect(pinAllSectionTypes(pinned)).toBe(pinned);
  });

  it('a standalone "% ats: skills" marks the next block outside skill sections', () => {
    const src = ADMIN_RESUME.replace('\\begin{itemize}\n    \\item Conhecimento', '% ats: skills\n\\begin{itemize}\n    \\item Conhecimento');
    expect(detectSkillLines(src).map((l) => l.kind)).toEqual(['grid', 'list']);
  });
});

describe('parseStructure', () => {
  it('finds entries from custom commands with their bullets', () => {
    const exp = parseStructure(ADMIN_RESUME).find((s) => s.type === 'experience')!;
    expect(exp.nodes).toHaveLength(1);
    expect(exp.nodes[0]).toMatchObject({ kind: 'entry', label: 'Hospital Exemplo' });
    expect(exp.nodes[0].detail).toContain('12/2018 – Presente');
    expect(exp.nodes[0].children!.map((c) => c.label)).toEqual([
      'Atendimento e orientação a pacientes e acompanhantes.',
      'Acompanhamento de senhas, autorizações e informações dos pacientes.',
    ]);
  });

  it('works with a different template (\\entry + itemize after it)', () => {
    const s = parseStructure(SAMPLE_RESUME);
    const exp = s.find((x) => x.type === 'experience')!;
    expect(exp.nodes[0]).toMatchObject({ kind: 'entry', label: 'Empresa Exemplo' });
    expect(exp.nodes[0].children).toHaveLength(3);
    const skills = s.find((x) => x.type === 'skills')!;
    expect(skills.nodes.map((n) => n.kind)).toEqual(['skills', 'skills', 'skills', 'skills']);
  });

  it('recognises one-argument bullet commands like Jake\'s \\resumeItem', () => {
    const src = String.raw`\newcommand{\resumeItem}[1]{\item\small{#1}}
\newcommand{\resumeSubheading}[4]{\item #1 #2 #3 #4}
\begin{document}
\section{Experience}
\resumeSubheading{Acme}{2020 -- 2023}{Engineer}{Remote}
\resumeItem{Built the billing service in Go}
\resumeItem{Cut infra costs by 30\%}
\end{document}`;
    const exp = parseStructure(src).find((x) => x.type === 'experience')!;
    expect(exp.nodes).toHaveLength(1);
    expect(exp.nodes[0].children!.map((c) => c.label)).toEqual(['Built the billing service in Go', 'Cut infra costs by 30%']);
  });
});

describe('keyword location', () => {
  it('reports the sections a keyword was found in', () => {
    const r = analyze(ADMIN_RESUME, 'Requisitos:\n- Pacote Office\n- Rotinas administrativas');
    const by = Object.fromEntries(r.keywords.map((k) => [k.keyword, k]));
    expect(by['Pacote Office'].foundIn).toEqual(['Resumo Profissional', 'Informações Adicionais']);
    expect(by['Rotinas administrativas']).toMatchObject({ status: 'experience' });
    expect(by['Rotinas administrativas'].foundIn).toEqual(['Resumo Profissional', 'Competências']);
  });
});
