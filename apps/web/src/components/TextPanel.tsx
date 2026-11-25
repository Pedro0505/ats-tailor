'use client';

import { useMemo } from 'react';
import type { AtsAnalysis } from '@/lib/api';
import { Card } from './ui';

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

export default function TextPanel({ analysis }: { analysis: AtsAnalysis | null }) {
  const parts = useMemo(() => {
    if (!analysis) return [];
    const terms = analysis.keywords.filter((k) => k.status !== 'missing').map((k) => k.keyword);
    if (!terms.length) return [{ text: analysis.plainText, hit: false }];
    terms.sort((a, b) => b.length - a.length);
    const re = new RegExp(`(?<![\\p{L}\\p{N}])(${terms.map(escapeRe).join('|')})(?![\\p{L}\\p{N}+#])`, 'giu');
    const out: { text: string; hit: boolean }[] = [];
    let last = 0;
    for (const m of analysis.plainText.matchAll(re)) {
      out.push({ text: analysis.plainText.slice(last, m.index), hit: false }, { text: m[0], hit: true });
      last = m.index + m[0].length;
    }
    out.push({ text: analysis.plainText.slice(last), hit: false });
    return out;
  }, [analysis]);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-subtle">
        Aproximação do texto que um ATS extrai do PDF. Se algo importante não aparece aqui, o ATS provavelmente também não
        vê. Palavras-chave da vaga encontradas estão destacadas.
      </p>
      <Card>
        <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed">
          {parts.map((p, i) =>
            p.hit ? (
              <mark key={i} className="rounded bg-good-soft px-0.5 text-good">
                {p.text}
              </mark>
            ) : (
              <span key={i}>{p.text}</span>
            ),
          )}
        </pre>
      </Card>
    </div>
  );
}
