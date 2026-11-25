import { analyze } from './ats-analyzer.js';
import { SAMPLE_RESUME } from '../resumes/sample-resume.js';
import { applySkillOps, detectSkillLines } from '../latex/skill-lines.js';
import { latexToPlainText } from '../latex/latex-to-text.js';

const JOB = `Desenvolvedor Back-end Pleno

Requisitos:
- Experiência com Node.js e TypeScript
- Conhecimento em Kubernetes, AWS e Docker
- Bancos relacionais (PostgreSQL)

Diferenciais:
- GraphQL
- Experiência com Kafka e OpenShift

Benefícios:
- Vale refeição`;

describe('latexToPlainText', () => {
  it('extracts readable text and drops layout commands', () => {
    const text = latexToPlainText(SAMPLE_RESUME);
    expect(text).toContain('Seu Nome');
    expect(text).toContain('voce@email.com');
    expect(text).toContain('reduzindo o tempo de carregamento em 40%');
    expect(text).toContain('Linguagens : TypeScript, JavaScript, Python, SQL');
    expect(text).not.toMatch(/textbf|extracolsep|tabular|0\.97/);
  });
});

describe('detectSkillLines', () => {
  it('finds the labelled lists inside the Skills section', () => {
    const lines = detectSkillLines(SAMPLE_RESUME);
    expect(lines.map((l) => l.label)).toEqual(['Linguagens', 'Frameworks', 'Ferramentas', 'Idiomas']);
    expect(lines[0].items).toEqual(['TypeScript', 'JavaScript', 'Python', 'SQL']);
    // "Português (nativo)" keeps its parentheses as one item
    expect(lines[3].items).toEqual(['Português (nativo)', 'Inglês (avançado)']);
  });

  it('supports "\\textbf{Label:} a, b" and plain "Label: a, b" lines', () => {
    const src = '\\section{Technical Skills}\n\\textbf{Cloud:} AWS, GCP \\\\\nTools: Git, Jira\n';
    const lines = detectSkillLines(src);
    expect(lines.map((l) => [l.label, l.items])).toEqual([
      ['Cloud', ['AWS', 'GCP']],
      ['Tools', ['Git', 'Jira']],
    ]);
  });
});

describe('applySkillOps', () => {
  it('adds escaped items keeping the line format', () => {
    const out = applySkillOps(SAMPLE_RESUME, [
      { type: 'add', lineId: 'linguagens', value: 'C#' },
      { type: 'add', lineId: 'linguagens', value: 'python' }, // duplicate, ignored
      { type: 'remove', lineId: 'ferramentas', value: 'Jest' },
    ]);
    expect(out).toContain('\\textbf{Linguagens}{: TypeScript, JavaScript, Python, SQL, C\\#} \\\\');
    expect(out).toContain('\\textbf{Ferramentas}{: Git, Docker, PostgreSQL} \\\\');
  });

  it('creates a new line cloned from the last one', () => {
    const out = applySkillOps(SAMPLE_RESUME, [{ type: 'createLine', label: 'Cloud', items: ['AWS', 'Kubernetes'] }]);
    expect(out).toContain('\\textbf{Cloud}{: AWS, Kubernetes}');
    expect(detectSkillLines(out).map((l) => l.id)).toContain('cloud');
  });
});

describe('analyze', () => {
  it('classifies keywords by importance and résumé status', () => {
    const r = analyze(SAMPLE_RESUME, JOB);
    const by = Object.fromEntries(r.keywords.map((k) => [k.keyword, k]));
    expect(by['Node.js']).toMatchObject({ importance: 'required', status: 'experience' });
    expect(by['Docker']).toMatchObject({ importance: 'required', status: 'skills-only' });
    expect(by['Kubernetes']).toMatchObject({ importance: 'required', status: 'missing', suggestedLineId: 'ferramentas' });
    expect(by['GraphQL']).toMatchObject({ importance: 'preferred', status: 'missing' });
    // never routed to the spoken-languages line
    expect(by['AWS'].suggestedLineId).not.toBe('idiomas');
    // goes where other databases already are
    expect(analyze(SAMPLE_RESUME, 'Requisitos:\n- Redis').keywords[0]).toMatchObject({
      keyword: 'Redis',
      suggestedLineId: 'ferramentas',
    });
    expect(by['OpenShift']).toMatchObject({ known: false, status: 'missing' });
    // "js" inside "Node.js" must not count as JavaScript
    expect(by['JavaScript']).toBeUndefined();
    expect(r.score).toBeGreaterThan(0);
    expect(r.score).toBeLessThan(100);
    expect(r.checks.some((c) => c.level === 'ok' && c.message.includes('glifos'))).toBe(true);
  });

  it('scores higher after adding the missing keywords', () => {
    const before = analyze(SAMPLE_RESUME, JOB).score;
    const tailored = applySkillOps(SAMPLE_RESUME, [
      { type: 'add', lineId: 'ferramentas', value: 'Kubernetes' },
      { type: 'add', lineId: 'ferramentas', value: 'AWS' },
      { type: 'add', lineId: 'frameworks', value: 'GraphQL' },
      { type: 'add', lineId: 'ferramentas', value: 'Kafka' },
    ]);
    const after = analyze(tailored, JOB);
    expect(after.score).toBeGreaterThan(before);
    expect(after.keywords.filter((k) => k.known && k.status === 'missing')).toEqual([]);
  });
});
