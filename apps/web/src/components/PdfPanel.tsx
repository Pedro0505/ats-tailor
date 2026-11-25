'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, type AtsAnalysis } from '@/lib/api';
import { Button, Card, cx } from './ui';

export function ChecksCard({ analysis }: { analysis: AtsAnalysis | null }) {
  if (!analysis) return null;
  const icon = { ok: '✓', warn: '!', info: 'i' };
  const cls = { ok: 'bg-good-soft text-good', warn: 'bg-warn-soft text-warn', info: 'bg-muted text-subtle' };
  return (
    <Card title="Checagens de compatibilidade ATS">
      <ul className="space-y-2">
        {analysis.checks.map((c, i) => (
          <li key={i} className="flex gap-2.5 text-sm">
            <span className={cx('mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold', cls[c.level])}>
              {icon[c.level]}
            </span>
            {c.message}
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default function PdfPanel({ latex, fileName }: { latex: string; fileName: string }) {
  const [status, setStatus] = useState<{ available: boolean; engine: string | null; hint: string | null } | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; log?: string } | null>(null);

  const check = useCallback(() => {
    api.compileStatus().then(setStatus).catch((e: Error) => setError({ message: e.message }));
  }, []);
  useEffect(check, [check]);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  const compile = async () => {
    setBusy(true);
    setError(null);
    try {
      const blob = await api.compile(latex);
      setUrl(URL.createObjectURL(blob));
    } catch (e) {
      setError({ message: (e as Error).message, log: e instanceof ApiError ? e.log : undefined });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex h-full flex-col gap-4">
      <Card
        title="PDF"
        actions={
          <>
            {url && (
              <a href={url} download={`${fileName}.pdf`} className="text-sm text-accent hover:underline">
                Baixar PDF
              </a>
            )}
            <Button variant="primary" onClick={compile} disabled={busy || !status?.available}>
              {busy ? 'Compilando…' : url ? 'Recompilar' : 'Compilar'}
            </Button>
          </>
        }
      >
        {status?.available ? (
          <p className="text-xs text-subtle">Compilador: {status.engine}</p>
        ) : status ? (
          <div className="space-y-2 text-sm">
            <p>{status.hint}</p>
            <Button onClick={check}>Verificar de novo</Button>
          </div>
        ) : (
          <p className="text-xs text-subtle">Verificando compilador…</p>
        )}
        {error && (
          <div className="mt-3 space-y-2">
            <p className="text-sm text-bad">{error.message}</p>
            {error.log && (
              <pre className="max-h-60 overflow-auto rounded bg-muted p-2 text-[11px] leading-snug">{error.log}</pre>
            )}
          </div>
        )}
      </Card>
      {url && <iframe src={url} title="Pré-visualização do PDF" className="min-h-[70vh] w-full flex-1 rounded-lg border border-line" />}
    </div>
  );
}
