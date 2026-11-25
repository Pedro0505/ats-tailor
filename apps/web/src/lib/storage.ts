'use client';

import { api, type Resume, type ResumeMeta } from './api';

/**
 * Résumé versions live in the visitor's own browser (IndexedDB). Nothing is stored on the
 * server, so each person only ever sees their own data, and the API can stay stateless.
 *
 * Falls back to memory when IndexedDB is unavailable (some private windows); `persistent`
 * tells the UI so it can warn that data will be lost on reload.
 */

const DB_NAME = 'ats-tailor';
const STORE = 'resumes';
const CHANNEL = 'ats-tailor-resumes';

let dbPromise: Promise<IDBDatabase | null> | null = null;
let seedPromise: Promise<boolean> | null = null;
const memory = new Map<string, Resume>();
export let persistent = true;

function openDb(): Promise<IDBDatabase | null> {
  dbPromise ??= new Promise<IDBDatabase | null>((resolve) => {
    // never hang the UI: if the database doesn't open in time, fall back to memory
    const timer = setTimeout(() => resolve(null), 4000);
    const done = (db: IDBDatabase | null) => {
      clearTimeout(timer);
      resolve(db);
    };
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
      req.onsuccess = () => {
        const db = req.result;
        // another tab (or the browser's "clear site data") needs the database: let it go,
        // and reopen on the next operation
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        done(db);
      };
      req.onerror = () => done(null);
      req.onblocked = () => done(null);
    } catch {
      done(null);
    }
  }).then((db) => {
    persistent = db !== null;
    return db;
  });
  return dbPromise!;
}

function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return openDb().then(
    (db) =>
      new Promise<T | undefined>((resolve, reject) => {
        if (!db) return resolve(undefined);
        const tx = db.transaction(STORE, mode);
        const req = fn(tx.objectStore(STORE));
        tx.oncomplete = () => resolve(req ? req.result : undefined);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error ?? new Error('Transação cancelada'));
      }),
  );
}

async function all(): Promise<Resume[]> {
  const db = await openDb();
  if (!db) return [...memory.values()];
  return (await run<Resume[]>('readonly', (s) => s.getAll() as IDBRequest<Resume[]>)) ?? [];
}

async function put(r: Resume): Promise<Resume> {
  const db = await openDb();
  if (!db) memory.set(r.id, r);
  else await run('readwrite', (s) => s.put(r));
  notifyOtherTabs(r.id);
  return r;
}

// --- cross-tab sync -------------------------------------------------------------------

let channel: BroadcastChannel | null = null;
function getChannel() {
  if (typeof BroadcastChannel === 'undefined') return null;
  channel ??= new BroadcastChannel(CHANNEL);
  return channel;
}
function notifyOtherTabs(id: string | null) {
  getChannel()?.postMessage({ id });
}
/** Calls `fn` when another tab of this browser changes a version (`id` null = many changed). */
export function onExternalChange(fn: (id: string | null) => void): () => void {
  const ch = getChannel();
  if (!ch) return () => {};
  const handler = (e: MessageEvent<{ id: string | null }>) => fn(e.data?.id ?? null);
  ch.addEventListener('message', handler);
  return () => ch.removeEventListener('message', handler);
}

// --- public API (same shape the server API had) ------------------------------------------

function meta(r: Resume): ResumeMeta {
  const { id, name, company, jobTitle, baseId, createdAt, updatedAt } = r;
  return { id, name, company, jobTitle, baseId, createdAt, updatedAt };
}

export const storage = {
  async listResumes(): Promise<ResumeMeta[]> {
    return (await all()).map(meta).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },

  async getResume(id: string): Promise<Resume> {
    const db = await openDb();
    const r = db ? await run<Resume>('readonly', (s) => s.get(id) as IDBRequest<Resume>) : memory.get(id);
    if (!r) throw new Error('Versão não encontrada');
    return r;
  },

  async createResume(data: Partial<Resume>): Promise<Resume> {
    const now = new Date().toISOString();
    return put({
      name: data.name?.trim() || 'Sem nome',
      latex: data.latex ?? '',
      company: data.company,
      jobTitle: data.jobTitle,
      jobDescription: data.jobDescription,
      baseId: data.baseId,
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
    });
  },

  async updateResume(id: string, data: Partial<Resume>): Promise<Resume> {
    const r = await storage.getResume(id);
    for (const key of ['name', 'latex', 'company', 'jobTitle', 'jobDescription'] as const) {
      if (data[key] !== undefined) r[key] = data[key];
    }
    r.updatedAt = new Date().toISOString();
    return put(r);
  },

  async duplicateResume(id: string, data: Partial<Resume>): Promise<Resume> {
    const src = await storage.getResume(id);
    return storage.createResume({
      latex: src.latex,
      jobDescription: src.jobDescription,
      ...data,
      name: data.name ?? `${src.name} (cópia)`,
      baseId: src.id,
    });
  },

  async deleteResume(id: string): Promise<void> {
    const db = await openDb();
    if (!db) memory.delete(id);
    else await run('readwrite', (s) => s.delete(id));
    notifyOtherTabs(id);
  },

  /**
   * Creates the starter résumé when the browser has none. Runs once per page even if called
   * concurrently (React StrictMode mounts effects twice in development).
   * Returns false when the sample could not be fetched: nothing is stored then, so the next
   * visit tries again instead of keeping an empty version forever.
   */
  ensureSeed(): Promise<boolean> {
    seedPromise ??= (async () => {
      if ((await all()).length) return true;
      try {
        const sample = await api.getSample();
        await storage.createResume({ name: 'Currículo base', latex: sample.latex });
        return true;
      } catch (e) {
        console.warn('[storage] não foi possível carregar o currículo de exemplo da API:', e);
        seedPromise = null;
        return false;
      }
    })();
    return seedPromise;
  },

  // --- backup ---

  async exportBackup(): Promise<Blob> {
    const resumes = await all();
    const payload = { app: 'ats-tailor', version: 1, exportedAt: new Date().toISOString(), resumes };
    return new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  },

  /**
   * Restores a backup. Accepts this app's export or the old server file (a plain array, e.g.
   * `apps/api/data/resumes.json`). Same id: the newer `updatedAt` wins.
   */
  async importBackup(text: string): Promise<{ added: number; updated: number; skipped: number }> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error('Arquivo de backup inválido (não é JSON).');
    }
    const list = Array.isArray(parsed) ? parsed : (parsed as { resumes?: unknown })?.resumes;
    if (!Array.isArray(list)) throw new Error('Backup sem a lista de currículos.');

    const existing = new Map((await all()).map((r) => [r.id, r]));
    const result = { added: 0, updated: 0, skipped: 0 };
    for (const raw of list as Partial<Resume>[]) {
      if (!raw || typeof raw.latex !== 'string') {
        result.skipped++;
        continue;
      }
      const now = new Date().toISOString();
      const r: Resume = {
        id: typeof raw.id === 'string' && raw.id ? raw.id : crypto.randomUUID(),
        name: typeof raw.name === 'string' && raw.name.trim() ? raw.name : 'Importado',
        latex: raw.latex,
        company: raw.company,
        jobTitle: raw.jobTitle,
        jobDescription: raw.jobDescription,
        baseId: raw.baseId,
        createdAt: raw.createdAt ?? now,
        updatedAt: raw.updatedAt ?? now,
      };
      const old = existing.get(r.id);
      if (old && old.updatedAt >= r.updatedAt) {
        result.skipped++;
        continue;
      }
      const db = await openDb();
      if (!db) memory.set(r.id, r);
      else await run('readwrite', (s) => s.put(r));
      if (old) result.updated++;
      else result.added++;
    }
    notifyOtherTabs(null);
    return result;
  },
};
