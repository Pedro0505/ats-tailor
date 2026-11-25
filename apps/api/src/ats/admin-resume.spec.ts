import { analyze } from './ats-analyzer.js';
import { ADMIN_RESUME } from '../__fixtures__/admin-resume.js';
import { applySkillOps, detectSkillLines } from '../latex/skill-lines.js';

const JOB = `Assistente Administrativo

Requisitos:
- Pacote Office (Excel avançado, Word)
- Atendimento ao cliente
- Emissão de notas fiscais e contas a pagar
- Experiência com ERP TOTVS

Diferenciais:
- Conhecimento em faturamento de convênios

Benefícios:
- Vale refeição e plano de saúde`;

describe('résumé with a tabularx skills grid', () => {
  it('detects the Competências grid as one skill block', () => {
    const lines = detectSkillLines(ADMIN_RESUME);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ id: 'competencias', kind: 'grid', label: 'Competências' });
    expect(lines[0].plainItems).toEqual([
      'Atendimento ao público e pacientes',
      'Rotinas administrativas',
      'Comunicação e orientação ao cliente',
      'Organização e controle de informações',
      'Agendamento de consultas e exames',
      'Suporte operacional',
    ]);
  });

  it('adds items keeping bullets, two columns and row spacing', () => {
    const out = applySkillOps(ADMIN_RESUME, [
      { type: 'add', lineId: 'competencias', value: 'Excel' },
      { type: 'add', lineId: 'competencias', value: 'Notas fiscais' },
      { type: 'add', lineId: 'competencias', value: 'Contas a pagar' },
    ]);
    expect(out).toContain(
      [
        '\\textbullet\\ Agendamento de consultas e exames &',
        '\\textbullet\\ Suporte operacional \\\\',
        '',
        '\\textbullet\\ Excel &',
        '\\textbullet\\ Notas fiscais \\\\',
        '',
        '\\textbullet\\ Contas a pagar \\\\',
        '',
        '\\end{tabularx}',
      ].join('\n'),
    );
    expect(detectSkillLines(out)[0].plainItems).toHaveLength(9);
  });

  it('removes an item and reflows the grid', () => {
    const out = applySkillOps(ADMIN_RESUME, [{ type: 'remove', lineId: 'competencias', value: 'Rotinas administrativas' }]);
    expect(out).toContain('\\textbullet\\ Atendimento ao público e pacientes &\n\\textbullet\\ Comunicação e orientação ao cliente \\\\');
    expect(out).not.toContain('Rotinas administrativas \\\\');
  });

  it('understands administrative job keywords', () => {
    const r = analyze(ADMIN_RESUME, JOB);
    const by = Object.fromEntries(r.keywords.map((k) => [k.keyword, k]));
    expect(by['Pacote Office']).toMatchObject({ importance: 'required', status: 'experience' });
    expect(by['Atendimento ao cliente']).toMatchObject({ importance: 'required', status: 'experience' });
    expect(by['Excel']).toMatchObject({ importance: 'required', status: 'missing', suggestedLineId: 'competencias' });
    expect(by['Notas fiscais']).toMatchObject({ status: 'missing' });
    expect(by['Contas a pagar']).toMatchObject({ status: 'missing' });
    expect(by['TOTVS']).toMatchObject({ status: 'missing' });
    // longest match wins: "faturamento de convênios" is not also counted as generic "Faturamento"
    expect(by['Faturamento hospitalar']).toMatchObject({ importance: 'preferred' });
    expect(by['Faturamento']).toBeUndefined();
    // perks section is ignored
    expect(by['Convênios']).toBeUndefined();
    expect(r.score).toBeGreaterThan(0);
  });

  it('glyph-mapping check depends on the compile engine', () => {
    const levelFor = (engine: string | null) =>
      analyze(ADMIN_RESUME, '', { engine }).checks.find((c) => /glyphtounicode|Unicode/.test(c.message))?.level;
    // no \pdfgentounicode in this résumé: only a problem when pdflatex is used
    expect(levelFor('tectonic')).toBe('ok');
    expect(levelFor('pdflatex')).toBe('warn');
    expect(levelFor('docker (texlive/texlive:latest)')).toBe('warn'); // runs pdflatex
    expect(levelFor(null)).toBe('warn');
  });

  it('plural and accents match: "relatórios" ~ "relatório", "autorizações" ~ "autorização"', () => {
    const r = analyze(ADMIN_RESUME, 'Requisitos:\n- Elaboração de relatório\n- Controle de autorização de procedimentos');
    const by = Object.fromEntries(r.keywords.map((k) => [k.keyword, k]));
    expect(by['Autorizações']).toMatchObject({ status: 'experience' });
  });
});
