export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export interface ResumeMeta {
  id: string;
  name: string;
  company?: string;
  jobTitle?: string;
  baseId?: string;
  createdAt: string;
  updatedAt: string;
}
export interface Resume extends ResumeMeta {
  latex: string;
  jobDescription?: string;
}

export type Importance = 'required' | 'preferred' | 'mentioned';
export type KeywordStatus = 'experience' | 'skills-only' | 'missing';

export interface KeywordResult {
  keyword: string;
  category: string;
  importance: Importance;
  jobCount: number;
  resumeCount: number;
  status: KeywordStatus;
  known: boolean;
  suggestedLineId?: string;
  foundIn: string[];
}

export const SECTION_TYPES = [
  'header',
  'summary',
  'experience',
  'education',
  'skills',
  'languages',
  'projects',
  'certifications',
  'other',
] as const;
export type SectionType = (typeof SECTION_TYPES)[number];

export interface StructureNode {
  kind: 'entry' | 'bullet' | 'skills';
  label: string;
  detail?: string;
  start: number;
  end: number;
  lineStart: number;
  lineEnd: number;
  children?: StructureNode[];
  skillLineId?: string;
}

export interface StructureSection {
  id: string;
  title: string;
  type: SectionType;
  origin: 'auto' | 'manual';
  start: number;
  end: number;
  lineStart: number;
  lineEnd: number;
  markerLine?: number;
  nodes: StructureNode[];
}

export interface SkillLine {
  id: string;
  kind: 'inline' | 'grid' | 'list';
  layout?: { type: 'grid'; columns: number } | { type: 'list' };
  label: string;
  lineNumber: number;
  start: number;
  end: number;
  separator: string;
  items: string[];
  plainItems: string[];
}

export interface AtsAnalysis {
  score: number;
  keywords: KeywordResult[];
  skillLines: SkillLine[];
  structure: StructureSection[];
  checks: { level: 'ok' | 'warn' | 'info'; message: string }[];
  plainText: string;
  stats: { words: number; matched: number; total: number };
}

export type SkillOp =
  | { type: 'add'; lineId: string; value: string }
  | { type: 'remove'; lineId: string; value: string }
  | { type: 'set'; lineId: string; items: string[] }
  | { type: 'createLine'; label: string; items: string[] };

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly log?: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init?.headers },
    });
  } catch {
    throw new ApiError(`Não foi possível conectar à API em ${API_URL}. Ela está rodando?`, 0);
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const msg = typeof body.message === 'string' ? body.message : body.message?.message ?? res.statusText;
    throw new ApiError(msg, res.status, body.log ?? body.message?.log);
  }
  if (res.status === 204) return undefined as T;
  const type = res.headers.get('content-type') ?? '';
  return (type.includes('application/json') ? res.json() : res.blob()) as Promise<T>;
}

const json = (body: unknown) => JSON.stringify(body);

/** Stateless API: résumés are stored in the browser (see storage.ts), never on the server. */
export const api = {
  getSample: () => request<{ name: string; latex: string }>('/sample'),
  analyze: (latex: string, jobDescription: string, signal?: AbortSignal) =>
    request<AtsAnalysis>('/ats/analyze', { method: 'POST', body: json({ latex, jobDescription }), signal }),
  apply: (latex: string, ops: SkillOp[]) =>
    request<{ latex: string }>('/latex/apply', { method: 'POST', body: json({ latex, ops }) }),
  setSectionType: (latex: string, sectionId: string, type: SectionType | null) =>
    request<{ latex: string }>('/latex/section-type', { method: 'POST', body: json({ latex, sectionId, type }) }),
  pinSections: (latex: string) => request<{ latex: string }>('/latex/pin-sections', { method: 'POST', body: json({ latex }) }),
  compileStatus: () => request<{ available: boolean; engine: string | null; hint: string | null }>('/compile/status'),
  compile: (latex: string) => request<Blob>('/compile', { method: 'POST', body: json({ latex }) }),
};
