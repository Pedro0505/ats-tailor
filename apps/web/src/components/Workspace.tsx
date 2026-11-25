'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, type AtsAnalysis, type Resume, type ResumeMeta, type SectionType, type SkillOp } from '@/lib/api';
import AtsPanel from './AtsPanel';
import SkillsPanel from './SkillsPanel';
import TextPanel from './TextPanel';
import StructurePanel, { SECTION_LABELS } from './StructurePanel';
import PdfPanel, { ChecksCard } from './PdfPanel';
import SplitPane from './SplitPane';
import { onExternalChange, persistent, storage } from '@/lib/storage';
import { Button, cx, inputCls, Modal } from './ui';

const LatexEditor = dynamic(() => import('./LatexEditor'), {
  ssr: false,
  loading: () => <div className="p-4 text-sm text-subtle">Carregando editor…</div>,
});

type Tab = 'ats' | 'structure' | 'skills' | 'text' | 'pdf';
const TABS: { key: Tab; label: string }[] = [
  { key: 'ats', label: 'Vaga & ATS' },
  { key: 'structure', label: 'Estrutura' },
  { key: 'skills', label: 'Skills' },
  { key: 'text', label: 'Texto ATS' },
  { key: 'pdf', label: 'PDF' },
];

type SaveState = 'saved' | 'dirty' | 'saving' | 'error';

function slugify(s: string) {
  return (
    s
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^\w]+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase() || 'curriculo'
  );
}

export default function Workspace() {
  const [list, setList] = useState<ResumeMeta[]>([]);
  const [current, setCurrent] = useState<Resume | null>(null);
  const [latex, setLatex] = useState('');
  const [job, setJob] = useState('');
  const [analysis, setAnalysis] = useState<AtsAnalysis | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [tab, setTab] = useState<Tab>('ats');
  const [save, setSave] = useState<SaveState>('saved');
  const [toast, setToast] = useState<{ msg: string; bad?: boolean } | null>(null);
  const [jump, setJump] = useState<{
    line: number;
    endLine?: number;
    key: number;
  }>();
  const [newOpen, setNewOpen] = useState(false);
  const [fatal, setFatal] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const notify = useCallback((msg: string, bad = false) => {
    setToast({ msg, bad });
    window.setTimeout(() => setToast(null), 3500);
  }, []);

  // Latest values for flushing a pending save before switching versions.
  const latest = useRef({ id: '', latex: '', job: '', rev: 0, savedRev: 0 });
  useEffect(() => {
    latest.current.id = current?.id ?? '';
    latest.current.latex = latex;
    latest.current.job = job;
  }, [current, latex, job]);

  const flush = useCallback(async () => {
    const l = latest.current;
    if (!l.id || l.rev === l.savedRev) return;
    const rev = l.rev;
    setSave('saving');
    try {
      await storage.updateResume(l.id, { latex: l.latex, jobDescription: l.job });
      l.savedRev = rev;
      setSave(l.rev === rev ? 'saved' : 'dirty');
    } catch {
      setSave('error');
    }
  }, []);

  const load = useCallback(
    async (id: string) => {
      await flush();
      const r = await storage.getResume(id);
      latest.current = {
        id: r.id,
        latex: r.latex,
        job: r.jobDescription ?? '',
        rev: 0,
        savedRev: 0,
      };
      setCurrent(r);
      setLatex(r.latex);
      setJob(r.jobDescription ?? '');
      setSave('saved');
      try {
        localStorage.setItem('lastResumeId', id);
      } catch {}
    },
    [flush],
  );

  const refreshList = useCallback(async () => {
    const l = await storage.listResumes();
    setList(l);
    return l;
  }, []);

  // initial load
  useEffect(() => {
    (async () => {
      try {
        const seeded = await storage.ensureSeed();
        const l = await refreshList();
        if (!persistent) notify('Este navegador não permite salvar dados: as versões serão perdidas ao recarregar.', true);
        // nothing stored and no sample: the header's "Importar" still works
        if (!seeded && !l.length) notify('Não foi possível carregar o currículo de exemplo (API fora do ar?). Use “Importar” para abrir um .tex.', true);
        let last: string | null = null;
        try {
          last = localStorage.getItem('lastResumeId');
        } catch {}
        const id = l.find((r) => r.id === last)?.id ?? l[0]?.id;
        if (id) await load(id);
      } catch (e) {
        setFatal((e as Error).message);
      }
    })();
  }, [load, refreshList, notify]);

  // keep tabs of the same browser in sync
  useEffect(
    () =>
      onExternalChange(async (id) => {
        const l = await refreshList();
        const cur = latest.current;
        if (!cur.id || (id !== null && id !== cur.id)) return;
        if (!l.some((r) => r.id === cur.id)) {
          if (l[0]) await load(l[0].id);
          return;
        }
        // reload only when there are no unsaved local edits
        if (cur.rev === cur.savedRev) {
          const r = await storage.getResume(cur.id);
          latest.current = { ...cur, latex: r.latex, job: r.jobDescription ?? '' };
          setCurrent(r);
          setLatex(r.latex);
          setJob(r.jobDescription ?? '');
        }
      }),
    [load, refreshList],
  );

  // debounced analysis
  useEffect(() => {
    if (!current) return;
    const ctrl = new AbortController();
    const t = window.setTimeout(async () => {
      setAnalyzing(true);
      try {
        setAnalysis(await api.analyze(latex, job, ctrl.signal));
      } catch (e) {
        if ((e as Error).name !== 'AbortError') console.error(e);
      } finally {
        if (!ctrl.signal.aborted) setAnalyzing(false);
      }
    }, 350);
    return () => {
      ctrl.abort();
      window.clearTimeout(t);
    };
  }, [latex, job, current]);

  // debounced autosave
  useEffect(() => {
    if (save !== 'dirty') return;
    const timer = window.setTimeout(flush, 1000);
    return () => window.clearTimeout(timer);
  }, [latex, job, save, flush]);

  // save on tab close
  useEffect(() => {
    const fn = (e: BeforeUnloadEvent) => {
      if (latest.current.rev !== latest.current.savedRev) {
        void flush();
        e.preventDefault();
      }
    };
    window.addEventListener('beforeunload', fn);
    return () => window.removeEventListener('beforeunload', fn);
  }, [flush]);

  const editLatex = (v: string) => {
    setLatex(v);
    latest.current.latex = v;
    latest.current.rev++;
    setSave('dirty');
  };
  const editJob = (v: string) => {
    setJob(v);
    latest.current.job = v;
    latest.current.rev++;
    setSave('dirty');
  };

  const applyOps = async (ops: SkillOp[]) => {
    if (!ops.length) return;
    try {
      const { latex: next } = await api.apply(latex, ops);
      if (next === latex) return notify('Nada a alterar (já estava no currículo).');
      editLatex(next);
      const added = ops.filter((o) => o.type === 'add').length;
      notify(added ? `${added} palavra(s)-chave adicionada(s).` : 'Linha de skills atualizada.');
    } catch (e) {
      notify((e as Error).message, true);
    }
  };

  const setSectionType = async (sectionId: string, type: SectionType | null) => {
    try {
      const { latex: next } = await api.setSectionType(latex, sectionId, type);
      editLatex(next);
      notify(type ? `Seção marcada como “${SECTION_LABELS[type]}”.` : 'Seção voltou para detecção automática.');
    } catch (e) {
      notify((e as Error).message, true);
    }
  };

  const pinSections = async () => {
    try {
      const { latex: next } = await api.pinSections(latex);
      editLatex(next);
      notify('Identificações gravadas como comentários % ats: no LaTeX.');
    } catch (e) {
      notify((e as Error).message, true);
    }
  };

  const createVersion = async (data: { name: string; company: string; jobTitle: string }) => {
    if (!current) return;
    const r = await storage.duplicateResume(current.id, {
      ...data,
      latex,
      jobDescription: '',
    });
    await refreshList();
    await load(r.id);
    setTab('ats');
    notify('Versão criada. Cole a descrição da vaga.');
  };

  const remove = async () => {
    if (!current || !window.confirm(`Excluir "${current.name}"? Isso não pode ser desfeito.`)) return;
    await storage.deleteResume(current.id);
    const l = await refreshList();
    if (l[0]) await load(l[0].id);
    else {
      const r = await storage.createResume({ name: 'Currículo base', latex: '' });
      await refreshList();
      await load(r.id);
    }
  };

  const importFile = async (file: File) => {
    const text = await file.text();
    if (/\.json$/i.test(file.name) || file.type === 'application/json') {
      try {
        const { added, updated, skipped } = await storage.importBackup(text);
        const l = await refreshList();
        if (!current && l[0]) await load(l[0].id);
        notify(`Backup restaurado: ${added} nova(s), ${updated} atualizada(s), ${skipped} ignorada(s).`);
      } catch (e) {
        notify((e as Error).message, true);
      }
      return;
    }
    const r = await storage.createResume({
      name: file.name.replace(/\.tex$/i, ''),
      latex: text,
    });
    await refreshList();
    await load(r.id);
    notify(`"${file.name}" importado.`);
  };

  const exportBackup = async () => {
    await flush();
    const blob = await storage.exportBackup();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `ats-tailor-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const download = () => {
    const blob = new Blob([latex], { type: 'application/x-tex' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${slugify(current?.name ?? 'curriculo')}.tex`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const rename = async () => {
    if (!current) return;
    const name = window.prompt('Novo nome da versão:', current.name)?.trim();
    if (!name) return;
    setCurrent(await storage.updateResume(current.id, { name }));
    await refreshList();
  };

  if (fatal) {
    return (
      <main className="flex flex-1 items-center justify-center p-6">
        <div className="max-w-md space-y-3 rounded-lg border border-line bg-surface p-6 text-sm">
          <p className="font-semibold text-bad">{fatal}</p>
          <p className="text-subtle">
            Recarregue a página. Se o problema continuar, verifique se o navegador permite armazenamento local
            (IndexedDB) para este site.
          </p>
        </div>
      </main>
    );
  }

  const saveLabel = {
    saved: 'Salvo',
    dirty: 'Alterações não salvas',
    saving: 'Salvando…',
    error: 'Erro ao salvar',
  }[save];

  return (
    <div className="flex h-screen flex-col">
      <header className="flex flex-wrap items-center gap-2 border-b border-line bg-surface px-4 py-2">
        <div className="mr-3 flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-accent text-xs font-bold text-white">
            CV
          </span>
          <span className="font-semibold">ATS Tailor</span>
        </div>
        <select
          className={cx(inputCls, 'w-auto max-w-[280px]')}
          value={current?.id ?? ''}
          onChange={(e) => load(e.target.value)}
          aria-label="Versão do currículo"
        >
          {list.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
              {r.company ? ` — ${r.company}` : ''}
            </option>
          ))}
        </select>
        <Button variant="ghost" onClick={rename} title="Renomear">
          Renomear
        </Button>
        <Button variant="primary" onClick={() => setNewOpen(true)}>
          + Versão para vaga
        </Button>
        <div className="ml-auto flex items-center gap-2">
          <span className={cx('text-xs', save === 'error' ? 'text-bad' : 'text-subtle')}>{saveLabel}</span>
          <Link href="/como-usar" className="rounded-md px-3 py-1.5 text-sm font-medium hover:bg-muted">
            Como usar
          </Link>
          <input
            ref={fileRef}
            type="file"
            accept=".tex,text/x-tex,.json,application/json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void importFile(f);
            }}
          />
          <Button onClick={() => fileRef.current?.click()} title="Importar um .tex ou restaurar um backup .json">
            Importar
          </Button>
          <Button onClick={download}>Baixar .tex</Button>
          <Button onClick={exportBackup} title="Baixar todas as versões deste navegador num arquivo .json">
            Backup
          </Button>
          <Button variant="danger" onClick={remove}>
            Excluir
          </Button>
        </div>
      </header>

      <main className="flex min-h-0 flex-1">
        <SplitPane
          storageKey="workspace-split"
          first={current && <LatexEditor value={latex} onChange={editLatex} jumpTo={jump} />}
          secondClassName="flex flex-col bg-canvas"
          second={
            <>
              <nav className="flex gap-1 border-b border-line bg-surface px-3">
                {TABS.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setTab(t.key)}
                    className={cx(
                      '-mb-px border-b-2 px-3 py-2.5 text-sm font-medium',
                      tab === t.key ? 'border-accent text-fg' : 'border-transparent text-subtle hover:text-fg',
                    )}
                  >
                    {t.label}
                    {t.key === 'ats' && analysis && job.trim() && (
                      <span className="ml-1.5 rounded bg-muted px-1.5 py-0.5 text-[11px] tabular-nums">
                        {analysis.score}
                      </span>
                    )}
                  </button>
                ))}
              </nav>
              <div className="min-h-0 flex-1 overflow-auto p-4">
                {tab === 'ats' && (
                  <div className="flex flex-col gap-4">
                    <AtsPanel
                      jobDescription={job}
                      onJobChange={editJob}
                      analysis={analysis}
                      analyzing={analyzing}
                      onAdd={(items) =>
                        applyOps(
                          items.map((i) => ({
                            type: 'add',
                            lineId: i.lineId,
                            value: i.keyword,
                          })),
                        )
                      }
                    />
                    <ChecksCard analysis={analysis} />
                  </div>
                )}
                {tab === 'structure' && (
                  <StructurePanel
                    analysis={analysis}
                    onSelect={(sel) => setJump({ ...sel, key: Date.now() })}
                    onSetType={setSectionType}
                    onPinAll={pinSections}
                    onOpenSkills={() => setTab('skills')}
                  />
                )}
                {tab === 'skills' && (
                  <SkillsPanel
                    analysis={analysis}
                    onOps={applyOps}
                    onJump={(line) => setJump({ line, key: Date.now() })}
                  />
                )}
                {tab === 'text' && <TextPanel analysis={analysis} />}
                {tab === 'pdf' && <PdfPanel latex={latex} fileName={slugify(current?.name ?? 'curriculo')} />}
              </div>
            </>
          }
        />
      </main>

      {toast && (
        <div
          className={cx(
            'fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-md px-4 py-2 text-sm shadow-lg',
            toast.bad ? 'bg-bad text-white' : 'bg-fg text-canvas',
          )}
          role="status"
        >
          {toast.msg}
        </div>
      )}

      <NewVersionModal
        open={newOpen}
        onClose={() => setNewOpen(false)}
        onCreate={createVersion}
        baseName={current?.name}
      />
    </div>
  );
}

function NewVersionModal({
  open,
  onClose,
  onCreate,
  baseName,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (d: { name: string; company: string; jobTitle: string }) => Promise<void>;
  baseName?: string;
}) {
  const [company, setCompany] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Modal open={open} title="Nova versão para uma vaga" onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await onCreate({
              company,
              jobTitle,
              name: [jobTitle, company].filter(Boolean).join(' @ ') || `${baseName} (cópia)`,
            });
            setCompany('');
            setJobTitle('');
            onClose();
          } finally {
            setBusy(false);
          }
        }}
      >
        <p className="text-sm text-subtle">Copia “{baseName}” para uma nova versão, mantendo o original intacto.</p>
        <label className="block space-y-1 text-sm">
          <span>Empresa</span>
          <input className={inputCls} value={company} onChange={(e) => setCompany(e.target.value)} autoFocus />
        </label>
        <label className="block space-y-1 text-sm">
          <span>Cargo</span>
          <input className={inputCls} value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} />
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            Criar versão
          </Button>
        </div>
      </form>
    </Modal>
  );
}
