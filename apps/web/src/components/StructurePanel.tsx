'use client';

import type { AtsAnalysis, SectionType, StructureNode, StructureSection } from '@/lib/api';
import { SECTION_TYPES } from '@/lib/api';
import { Button, Card, cx } from './ui';

export const SECTION_LABELS: Record<SectionType, string> = {
  header: 'Cabeçalho',
  summary: 'Resumo / Objetivo',
  experience: 'Experiência',
  education: 'Formação',
  skills: 'Skills / Competências',
  languages: 'Idiomas',
  projects: 'Projetos',
  certifications: 'Cursos / Certificações',
  other: 'Outros',
};

/** Badge colors per type, built on the theme tokens. */
const TYPE_CLS: Record<SectionType, string> = {
  header: 'bg-muted text-subtle',
  summary: 'bg-accent/15 text-accent',
  experience: 'bg-good-soft text-good',
  education: 'bg-warn-soft text-warn',
  skills: 'bg-bad-soft text-bad',
  languages: 'bg-bad-soft text-bad',
  projects: 'bg-good-soft text-good',
  certifications: 'bg-warn-soft text-warn',
  other: 'bg-muted text-subtle',
};

export interface Selection {
  line: number;
  endLine?: number;
}

interface Props {
  analysis: AtsAnalysis | null;
  onSelect: (sel: Selection) => void;
  onSetType: (sectionId: string, type: SectionType | null) => void;
  onPinAll: () => void;
  onOpenSkills: () => void;
}

function NodeRow({ node, depth, onSelect, onOpenSkills }: { node: StructureNode; depth: number; onSelect: Props['onSelect']; onOpenSkills: Props['onOpenSkills'] }) {
  const icon = node.kind === 'entry' ? '▸' : node.kind === 'skills' ? '▦' : '•';
  return (
    <li>
      <div className={cx('group flex items-start gap-2 rounded px-2 py-1 hover:bg-muted', depth > 0 && 'ml-5')}>
        <span className={cx('mt-px w-3 shrink-0 text-center text-xs', node.kind === 'entry' ? 'text-accent' : node.kind === 'skills' ? 'text-bad' : 'text-subtle')}>
          {icon}
        </span>
        <button
          type="button"
          onClick={() => onSelect({ line: node.lineStart, endLine: node.lineEnd })}
          className="min-w-0 flex-1 text-left text-sm"
          title={`Selecionar no editor (linhas ${node.lineStart}–${node.lineEnd})`}
        >
          <span className={cx(node.kind === 'entry' && 'font-medium', node.kind === 'bullet' && 'text-subtle')}>{node.label}</span>
          {node.detail && <span className="ml-2 text-xs text-subtle">{node.detail}</span>}
        </button>
        {node.kind === 'skills' && (
          <button type="button" onClick={onOpenSkills} className="shrink-0 text-xs text-accent opacity-0 hover:underline group-hover:opacity-100">
            editar itens
          </button>
        )}
        <span className="shrink-0 text-[11px] tabular-nums text-subtle opacity-0 group-hover:opacity-100">L{node.lineStart}</span>
      </div>
      {node.children && node.children.length > 0 && (
        <ul>
          {node.children.map((c) => (
            <NodeRow key={c.start} node={c} depth={depth + 1} onSelect={onSelect} onOpenSkills={onOpenSkills} />
          ))}
        </ul>
      )}
    </li>
  );
}

function SectionCard({ section, onSelect, onSetType, onOpenSkills }: { section: StructureSection } & Omit<Props, 'analysis' | 'onPinAll'>) {
  const entries = section.nodes.filter((n) => n.kind === 'entry').length;
  const bullets = section.nodes.reduce((n, x) => n + (x.kind === 'bullet' ? 1 : 0) + (x.children?.length ?? 0), 0);
  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <button
            type="button"
            className="text-left hover:underline"
            onClick={() => onSelect({ line: section.lineStart, endLine: section.lineEnd })}
            title="Selecionar a seção inteira no editor"
          >
            {section.title}
          </button>
          <span className={cx('shrink-0 whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-medium', TYPE_CLS[section.type])}>{SECTION_LABELS[section.type]}</span>
        </span>
      }
      actions={
        section.type === 'header' ? (
          <span className="text-[11px] text-subtle">antes da 1ª seção</span>
        ) : (
          <label className="flex items-center gap-1.5 text-xs text-subtle">
            <span className={cx('rounded px-1 py-px text-[10px] uppercase tracking-wide', section.origin === 'manual' ? 'bg-accent/15 text-accent' : 'bg-muted')}>
              {section.origin === 'manual' ? 'manual' : 'auto'}
            </span>
            <select
              aria-label={`Tipo da seção ${section.title}`}
              className="rounded border border-line bg-surface px-1.5 py-1 text-xs text-fg"
              value={section.origin === 'manual' ? section.type : 'auto'}
              onChange={(e) => onSetType(section.id, e.target.value === 'auto' ? null : (e.target.value as SectionType))}
            >
              <option value="auto">Automático</option>
              {SECTION_TYPES.filter((t) => t !== 'header').map((t) => (
                <option key={t} value={t}>
                  {SECTION_LABELS[t]}
                </option>
              ))}
            </select>
          </label>
        )
      }
    >
      {section.nodes.length ? (
        <ul className="-mx-2 space-y-0.5">
          {section.nodes.map((n) => (
            <NodeRow key={n.start} node={n} depth={0} onSelect={onSelect} onOpenSkills={onOpenSkills} />
          ))}
        </ul>
      ) : (
        <p className="text-xs text-subtle">Texto corrido (linhas {section.lineStart}–{section.lineEnd}).</p>
      )}
      {(entries > 0 || bullets > 0) && (
        <p className="mt-2 text-[11px] text-subtle">
          {entries > 0 && `${entries} entrada${entries > 1 ? 's' : ''}`}
          {entries > 0 && bullets > 0 && ' · '}
          {bullets > 0 && `${bullets} bullet${bullets > 1 ? 's' : ''}`}
        </p>
      )}
    </Card>
  );
}

export default function StructurePanel({ analysis, onSelect, onSetType, onPinAll, onOpenSkills }: Props) {
  const sections = analysis?.structure ?? [];
  const autoCount = sections.filter((s) => s.origin === 'auto' && s.type !== 'header').length;

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="space-y-2 text-sm">
          <p>
            O que o sistema identificou no seu LaTeX. O <strong>tipo</strong> de cada seção define onde as palavras-chave
            entram (Skills/Idiomas) e o que conta como “no texto” (Resumo, Experiência…). Clique num item para selecioná-lo
            no editor.
          </p>
          <p className="text-subtle">
            Ao corrigir um tipo, o sistema grava um comentário <code className="rounded bg-muted px-1">% ats: experience</code>{' '}
            acima do título. Ele não aparece no PDF e você também pode escrevê-lo à mão.
          </p>
          {autoCount > 0 && (
            <Button onClick={onPinAll} className="mt-1">
              Fixar as {autoCount} identificações automáticas no LaTeX
            </Button>
          )}
        </div>
      </Card>

      {sections.map((s) => (
        <SectionCard key={s.id} section={s} onSelect={onSelect} onSetType={onSetType} onOpenSkills={onOpenSkills} />
      ))}

      <Card title="Marcações disponíveis">
        <ul className="space-y-1.5 text-xs">
          <li>
            <code className="rounded bg-muted px-1">% ats: &lt;tipo&gt;</code> numa linha logo acima de{' '}
            <code className="rounded bg-muted px-1">\section</code>: define o tipo da seção. Tipos:{' '}
            {SECTION_TYPES.filter((t) => t !== 'header').join(', ')}.
          </li>
          <li>
            <code className="rounded bg-muted px-1">% ats: skills</code> numa linha sozinha acima de uma linha, grade ou lista,
            em qualquer seção: transforma o bloco seguinte num alvo de palavras-chave.
          </li>
          <li>
            <code className="rounded bg-muted px-1">… % ats: skills</code> no fim de uma linha{' '}
            <code className="rounded bg-muted px-1">Rótulo: a, b, c</code>: o mesmo, só para aquela linha.
          </li>
          <li>
            Entradas são comandos com 2+ argumentos definidos no preâmbulo (ex.:{' '}
            <code className="rounded bg-muted px-1">\experiencia{'{…}{…}'}</code>). Bullets são{' '}
            <code className="rounded bg-muted px-1">\item</code> ou comandos de 1 argumento que usam{' '}
            <code className="rounded bg-muted px-1">\item</code>.
          </li>
        </ul>
      </Card>
    </div>
  );
}
