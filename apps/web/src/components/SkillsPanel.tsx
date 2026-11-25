'use client';

import { useState } from 'react';
import type { AtsAnalysis, SkillLine, SkillOp } from '@/lib/api';
import { Button, Card, cx, inputCls } from './ui';

interface Props {
  analysis: AtsAnalysis | null;
  onOps: (ops: SkillOp[]) => void;
  onJump: (line: number) => void;
}

const norm = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

function LineEditor({ line, jobTerms, onOps, onJump }: { line: SkillLine; jobTerms: Set<string>; onOps: Props['onOps']; onJump: Props['onJump'] }) {
  const [draft, setDraft] = useState('');
  const inJob = (plain: string) => jobTerms.has(norm(plain));

  const add = () => {
    const values = draft.split(',').map((v) => v.trim()).filter(Boolean);
    if (!values.length) return;
    onOps(values.map((value) => ({ type: 'add', lineId: line.id, value })));
    setDraft('');
  };

  const move = (idx: number, dir: -1 | 1) => {
    const items = [...line.items];
    const j = idx + dir;
    if (j < 0 || j >= items.length) return;
    [items[idx], items[j]] = [items[j], items[idx]];
    onOps([{ type: 'set', lineId: line.id, items }]);
  };

  const prioritize = () => {
    const idx = line.items.map((_, i) => i);
    idx.sort((a, b) => Number(inJob(line.plainItems[b])) - Number(inJob(line.plainItems[a])) || a - b);
    onOps([{ type: 'set', lineId: line.id, items: idx.map((i) => line.items[i]) }]);
  };

  return (
    <Card
      title={
        <button type="button" className="hover:underline" onClick={() => onJump(line.lineNumber)} title="Ir para a linha no editor">
          {line.label}{' '}
          <span className="font-normal text-subtle">
            · linha {line.lineNumber}
            {line.layout?.type === 'grid' && ` · grade de ${line.layout.columns} colunas`}
            {line.kind === 'list' && ' · lista'}
          </span>
        </button>
      }
      actions={
        jobTerms.size > 0 && (
          <Button variant="ghost" className="px-2 py-1 text-xs" onClick={prioritize} title="Coloca primeiro os itens que aparecem na vaga">
            Priorizar itens da vaga
          </Button>
        )
      }
    >
      <div className="flex flex-wrap gap-1.5">
        {line.plainItems.map((plain, i) => (
          <span
            key={`${plain}-${i}`}
            className={cx(
              'group inline-flex items-center gap-1 rounded-md border py-0.5 pl-2 pr-1 text-xs',
              inJob(plain) ? 'border-good/40 bg-good-soft text-good' : 'border-line bg-muted',
            )}
          >
            <button type="button" className="opacity-0 group-hover:opacity-60 hover:!opacity-100" onClick={() => move(i, -1)} aria-label={`Mover ${plain} para a esquerda`}>
              ‹
            </button>
            {plain}
            <button type="button" className="opacity-0 group-hover:opacity-60 hover:!opacity-100" onClick={() => move(i, 1)} aria-label={`Mover ${plain} para a direita`}>
              ›
            </button>
            <button
              type="button"
              className="ml-0.5 rounded px-1 opacity-50 hover:bg-bad-soft hover:text-bad hover:opacity-100"
              onClick={() => onOps([{ type: 'remove', lineId: line.id, value: plain }])}
              aria-label={`Remover ${plain}`}
            >
              ×
            </button>
          </span>
        ))}
      </div>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input className={inputCls} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Adicionar (separe por vírgula)" />
        <Button type="submit" disabled={!draft.trim()}>
          Adicionar
        </Button>
      </form>
    </Card>
  );
}

export default function SkillsPanel({ analysis, onOps, onJump }: Props) {
  const [label, setLabel] = useState('');
  const [items, setItems] = useState('');
  const lines = analysis?.skillLines ?? [];
  const jobTerms = new Set(
    (analysis?.keywords ?? []).map((k) => norm(k.keyword)),
  );

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-subtle">
        Linhas detectadas na seção de skills. As alterações são aplicadas direto no LaTeX, mantendo a formatação original.
        Itens em verde aparecem na vaga.
      </p>
      {lines.map((l) => (
        <LineEditor key={l.id} line={l} jobTerms={jobTerms} onOps={onOps} onJump={onJump} />
      ))}
      {lines.some((l) => l.kind === 'inline') && (
        <Card title="Nova linha de skills">
          <form
            className="flex flex-col gap-2 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              onOps([{ type: 'createLine', label: label.trim(), items: items.split(',').map((s) => s.trim()).filter(Boolean) }]);
              setLabel('');
              setItems('');
            }}
          >
            <input className={cx(inputCls, 'sm:w-40')} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Rótulo (ex.: Cloud)" />
            <input className={inputCls} value={items} onChange={(e) => setItems(e.target.value)} placeholder="AWS, Kubernetes, Terraform" />
            <Button type="submit" disabled={!label.trim() || !items.trim()}>
              Criar
            </Button>
          </form>
        </Card>
      )}
      {!lines.length && (
        <Card>
          <p className="text-sm">
            Nenhuma linha de skills encontrada. O detector procura uma seção cujo título contenha “Skills”, “Habilidades”,
            “Tecnologias”, “Competências”… com linhas como <code className="rounded bg-muted px-1">\textbf{'{Linguagens}'}: Java, Python</code>.
            Você também pode marcar qualquer linha com o comentário <code className="rounded bg-muted px-1">% ats:skills</code>.
          </p>
        </Card>
      )}
    </div>
  );
}
