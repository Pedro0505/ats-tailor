'use client';

import { useEffect, useRef, useState } from 'react';
import type { AtsAnalysis, Importance, KeywordResult, SkillLine } from '@/lib/api';
import { Button, Card, cx } from './ui';

interface Props {
  jobDescription: string;
  onJobChange: (v: string) => void;
  analysis: AtsAnalysis | null;
  analyzing: boolean;
  onAdd: (items: { keyword: string; lineId: string }[]) => void;
}

const GROUPS: { key: Importance | 'unknown'; title: string; hint: string }[] = [
  { key: 'required', title: 'Requisitos', hint: 'Peso 3 no score' },
  { key: 'mentioned', title: 'Mencionadas', hint: 'Peso 2' },
  { key: 'preferred', title: 'Diferenciais', hint: 'Peso 1' },
  { key: 'unknown', title: 'Outros termos detectados', hint: 'Fora do dicionário, não contam no score — confira se fazem sentido' },
];

const STATUS: Record<KeywordResult['status'], { label: string; cls: string; dot: string }> = {
  experience: { label: 'No texto (resumo, experiência…)', cls: 'border-good/30 bg-good-soft text-good', dot: 'bg-good' },
  'skills-only': { label: 'Só na lista de skills', cls: 'border-warn/30 bg-warn-soft text-warn', dot: 'bg-warn' },
  missing: { label: 'Faltando', cls: 'border-bad/30 bg-bad-soft text-bad', dot: 'bg-bad' },
};

function ScoreRing({ score }: { score: number }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const color = score >= 75 ? 'var(--good)' : score >= 50 ? 'var(--warn)' : 'var(--bad)';
  return (
    <svg width="88" height="88" viewBox="0 0 88 88" role="img" aria-label={`Score ${score}`}>
      <circle cx="44" cy="44" r={r} fill="none" stroke="var(--line)" strokeWidth="8" />
      <circle
        cx="44"
        cy="44"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="8"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - score / 100)}
        transform="rotate(-90 44 44)"
        style={{ transition: 'stroke-dashoffset .4s ease' }}
      />
      <text x="44" y="50" textAnchor="middle" fontSize="20" fontWeight="700" fill="currentColor">
        {score}
      </text>
    </svg>
  );
}

function KeywordChip({ k, lines, onAdd }: { k: KeywordResult; lines: SkillLine[]; onAdd: Props['onAdd'] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const st = STATUS[k.status];

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const sorted = [...lines].sort((a, b) => Number(b.id === k.suggestedLineId) - Number(a.id === k.suggestedLineId));
  const missing = k.status === 'missing';

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => missing && lines.length && setOpen((o) => !o)}
        className={cx(
          'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium',
          st.cls,
          missing && lines.length ? 'cursor-pointer hover:brightness-95' : 'cursor-default',
        )}
        title={`${st.label} · ${k.jobCount}× na vaga · ${k.resumeCount}× no currículo${
          k.foundIn.length ? `\nAparece em: ${k.foundIn.join(', ')}` : ''
        }`}
      >
        <span className={cx('h-1.5 w-1.5 rounded-full', st.dot)} />
        {k.keyword}
        {k.jobCount > 1 && <span className="opacity-60">×{k.jobCount}</span>}
        {missing && lines.length > 0 && <span aria-hidden>+</span>}
      </button>
      {open && (
        <div className="absolute left-0 top-full z-20 mt-1 w-56 rounded-md border border-line bg-surface p-1 shadow-lg">
          <p className="px-2 py-1 text-[11px] text-subtle">Adicionar “{k.keyword}” em:</p>
          {sorted.map((l) => (
            <button
              key={l.id}
              type="button"
              className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-sm hover:bg-muted"
              onClick={() => {
                onAdd([{ keyword: k.keyword, lineId: l.id }]);
                setOpen(false);
              }}
            >
              {l.label}
              {l.id === k.suggestedLineId && <span className="text-[10px] text-accent">sugerido</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function AtsPanel({ jobDescription, onJobChange, analysis, analyzing, onAdd }: Props) {
  const lines = analysis?.skillLines ?? [];
  const missingKnown = analysis?.keywords.filter((k) => k.known && k.status === 'missing' && k.suggestedLineId) ?? [];
  const missingRequired = missingKnown.filter((k) => k.importance !== 'preferred');
  const skillsOnly = analysis?.keywords.filter((k) => k.known && k.status === 'skills-only' && k.importance === 'required') ?? [];

  const addAll = (list: KeywordResult[]) =>
    onAdd(list.map((k) => ({ keyword: k.keyword, lineId: k.suggestedLineId! })));

  return (
    <div className="flex flex-col gap-4">
      <Card title="Descrição da vaga" actions={analyzing && <span className="text-xs text-subtle">analisando…</span>}>
        <textarea
          value={jobDescription}
          onChange={(e) => onJobChange(e.target.value)}
          placeholder={'Cole aqui a descrição completa da vaga.\n\nDica: mantenha os títulos ("Requisitos", "Diferenciais"…) — eles definem o peso de cada palavra-chave.'}
          className="h-44 w-full resize-y rounded-md border border-line bg-surface p-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
        />
      </Card>

      {analysis && jobDescription.trim() && (
        <>
          <Card>
            <div className="flex items-center gap-5">
              <ScoreRing score={analysis.score} />
              <div className="flex-1 space-y-1.5">
                <p className="text-sm font-semibold">Aderência de palavras-chave</p>
                <p className="text-sm text-subtle">
                  {analysis.stats.matched} de {analysis.stats.total} skills da vaga aparecem no currículo.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {missingRequired.length > 0 && (
                    <Button variant="primary" onClick={() => addAll(missingRequired)}>
                      Adicionar {missingRequired.length} faltando (requisitos)
                    </Button>
                  )}
                  {missingKnown.length > missingRequired.length && (
                    <Button onClick={() => addAll(missingKnown)}>Adicionar todas ({missingKnown.length})</Button>
                  )}
                </div>
              </div>
            </div>
            {skillsOnly.length > 0 && (
              <p className="mt-3 rounded-md bg-warn-soft px-3 py-2 text-xs text-warn">
                <strong>{skillsOnly.map((k) => k.keyword).join(', ')}</strong> são requisitos mas só aparecem na lista de
                skills. Citá-los numa experiência (com contexto e resultado) pesa mais para recrutadores e para ATS que
                avaliam contexto.
              </p>
            )}
            {!lines.length && (
              <p className="mt-3 rounded-md bg-bad-soft px-3 py-2 text-xs text-bad">
                Nenhuma linha de skills detectada. Use uma seção <code>\section{'{Skills}'}</code> com linhas no formato{' '}
                <code>\textbf{'{Rótulo}'}: a, b, c</code>, ou marque a linha com o comentário <code>% ats:skills</code>.
              </p>
            )}
          </Card>

          {GROUPS.map((g) => {
            const list = analysis.keywords.filter((k) => (g.key === 'unknown' ? !k.known : k.known && k.importance === g.key));
            if (!list.length) return null;
            return (
              <Card key={g.key} title={<>{g.title} <span className="ml-1 font-normal text-subtle">({list.length})</span></>} actions={<span className="text-[11px] text-subtle">{g.hint}</span>}>
                <div className="flex flex-wrap gap-1.5">
                  {list.map((k) => (
                    <KeywordChip key={k.keyword} k={k} lines={lines} onAdd={onAdd} />
                  ))}
                </div>
              </Card>
            );
          })}

          <div className="flex flex-wrap gap-4 px-1 text-[11px] text-subtle">
            {Object.values(STATUS).map((s) => (
              <span key={s.label} className="inline-flex items-center gap-1.5">
                <span className={cx('h-2 w-2 rounded-full', s.dot)} />
                {s.label}
              </span>
            ))}
            <span>Clique numa palavra faltando para adicioná-la.</span>
          </div>
        </>
      )}
    </div>
  );
}
