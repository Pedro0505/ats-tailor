import { latexToPlainText } from '../latex/latex-to-text.js';
import { normalize, stripComments } from '../latex/latex-utils.js';
import { detectSkillLines, SkillLine } from '../latex/skill-lines.js';
import { SKILL_CONTAINERS } from '../latex/sections.js';
import { parseStructure, StructureSection } from '../latex/structure.js';
import { SKILLS, SkillCategory, SkillEntry } from './skills-dictionary.js';

export type Importance = 'required' | 'preferred' | 'mentioned';
export type KeywordStatus = 'experience' | 'skills-only' | 'missing';

export interface KeywordResult {
  keyword: string;
  category: SkillCategory | 'other';
  importance: Importance;
  /** Occurrences in the job description. */
  jobCount: number;
  /** Occurrences in the whole résumé text. */
  resumeCount: number;
  status: KeywordStatus;
  /** True when it came from the dictionary (vs. a detected unknown term). */
  known: boolean;
  /** Suggested skill line to receive it, when missing. */
  suggestedLineId?: string;
  /** Titles of the résumé sections where it appears. */
  foundIn: string[];
}

export interface AtsCheck {
  level: 'ok' | 'warn' | 'info';
  message: string;
}

export interface AtsAnalysis {
  score: number;
  keywords: KeywordResult[];
  skillLines: SkillLine[];
  /** Section map (auto-detected + `% ats:` markers). */
  structure: Omit<StructureSection, 'plainText'>[];
  checks: AtsCheck[];
  plainText: string;
  stats: { words: number; matched: number; total: number };
}

const IMPORTANCE_WEIGHT: Record<Importance, number> = { required: 3, preferred: 1, mentioned: 2 };

const REQUIRED_HEADER =
  /requisitos|requirements|qualifica|must[- ]have|obrigat|o que (voce|você) precisa|what you('| wi)ll need|what we('| a)re looking|responsabilidades|responsibilities|esperamos|you have|necess[aá]ri/i;
const PREFERRED_HEADER =
  /diferencia|desej[aá]v|nice[- ]to[- ]have|plus|bonus|b[oô]nus|preferred|seria legal|ser[aá] um diferencial|good to have/i;

// --- Matching -----------------------------------------------------------------

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}

// A preceding "." blocks matches so "js" doesn't hit inside "Node.js".
const BEFORE = '(?<![\\p{L}\\p{N}+#.])';
const AFTER = '(?![\\p{L}\\p{N}+#]|\\.[\\p{L}])';

interface AliasMatcher {
  entry: SkillEntry;
  /** Case-sensitive aliases run on the original text, the others on the normalized one. */
  cs: boolean;
  re: RegExp;
  length: number;
}

/** Lets "relatório" also match "relatórios" and "notificação" match "notificações" (normalized). */
function pluralSuffix(alias: string): string {
  if (!/[a-z]$/.test(alias) || alias.length < 4 || alias.endsWith('cao')) return '';
  return '(?:s|es)?';
}

/** All aliases, longest first: a longer phrase consumes the text before shorter ones see it. */
const ALIASES: AliasMatcher[] = SKILLS.flatMap((entry) =>
  entry.aliases.map((a) => {
    const cs = a.startsWith('=');
    const raw = cs ? a.slice(1) : normalize(a);
    let pattern = escapeRe(raw) + (cs ? '' : pluralSuffix(raw));
    // "-ção" plurals become "-ções": normalized "cao" -> "coes"
    if (!cs && raw.endsWith('cao')) pattern = `${escapeRe(raw.slice(0, -3))}(?:cao|coes)`;
    return { entry, cs, re: new RegExp(`${BEFORE}${pattern}${AFTER}`, 'gu'), length: raw.length };
  }),
).sort((a, b) => b.length - a.length);

/** Lowercase + accent stripping that keeps every char at the same index as the original. */
function normalizeAligned(text: string): string {
  let out = '';
  for (const ch of text.split('')) {
    const n = normalize(ch);
    out += n.length === 1 ? n : ch.length === 1 && n.length === 0 ? ch : (n[0] ?? ' ');
  }
  return out;
}

const blank = (s: string, start: number, end: number) => s.slice(0, start) + ' '.repeat(end - start) + s.slice(end);

/** Counts dictionary skills in a text. Overlapping matches go to the longest alias. */
function countSkills(text: string): Map<SkillEntry, number> {
  let original = text;
  let norm = normalizeAligned(text);
  const counts = new Map<SkillEntry, number>();
  for (const a of ALIASES) {
    a.re.lastIndex = 0;
    const matches = [...(a.cs ? original : norm).matchAll(a.re)];
    if (!matches.length) continue;
    counts.set(a.entry, (counts.get(a.entry) ?? 0) + matches.length);
    for (const m of matches) {
      const end = m.index + m[0].length;
      original = blank(original, m.index, end);
      norm = blank(norm, m.index, end);
    }
  }
  return counts;
}

function countTerm(term: string, original: string, normalized: string): number {
  const re = new RegExp(`${BEFORE}${escapeRe(normalize(term))}${AFTER}`, 'gu');
  return normalized.match(re)?.length ?? 0;
}

// --- Job description parsing -----------------------------------------------------

const SKIP_HEADER =
  /^(benef[ií]cios|benefits|perks|sobre (a empresa|a vaga|n[oó]s)|about (us|the company)|quem somos|local( de trabalho)?|sal[aá]rio|remunera[cç][aã]o|hor[aá]rio|jornada|etapas do processo|processo seletivo)\b/i;

/** Splits the job description into blocks tagged by importance using its headers. */
function segmentJob(job: string): { text: string; importance: Importance }[] {
  const out: { text: string; importance: Importance }[] = [];
  // 'skip' = sections that describe the company or perks, not skills (Benefícios, Sobre nós…)
  let current: Importance | 'skip' = 'mentioned';
  for (const raw of job.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const isHeader = line.length <= 70 && !/[.;]$/.test(line) && !/^[-•*·]/.test(line);
    if (isHeader) {
      const before: Importance | 'skip' = current;
      if (PREFERRED_HEADER.test(line)) current = 'preferred';
      else if (REQUIRED_HEADER.test(line)) current = 'required';
      else if (SKIP_HEADER.test(line)) current = 'skip';
      else if (/^(atividades|responsabilidades|o que (voc[eê]|vai) fazer|descri[cç][aã]o)/i.test(line)) current = 'mentioned';
      // the header line itself is not content
      if (current !== before || SKIP_HEADER.test(line)) continue;
    }
    if (current !== 'skip') out.push({ text: line, importance: current });
  }
  return out;
}

const UNKNOWN_STOP = new Set(
  [
    'CLT', 'PJ', 'CV', 'PCD', 'PCDs', 'RH', 'HR', 'CEO', 'CTO', 'CFO', 'VR', 'VA', 'PLR', 'TI', 'IT', 'OK', 'USA', 'EUA',
    'LATAM', 'BR', 'SP', 'RJ', 'MG', 'PR', 'RS', 'SC', 'GMT', 'UTC', 'FAQ', 'LGBTQIA', 'LGBT', 'B2B', 'B2C', 'SaaS', 'ASAP',
    'Home', 'Office', 'WhatsApp', 'LinkedIn', 'Gympass', 'Wellhub', 'iFood', 'Totalpass', 'PIX', 'MEI', 'CNPJ', 'CPF',
    'KPIs', 'KPI', 'OKRs', 'OKR', 'NPS', 'ROI', 'MVP', 'PDI', 'PPR', 'EAD', 'DM',
  ].map((s) => s.toLowerCase()),
);

/**
 * Picks technical-looking terms the dictionary does not know about:
 * acronyms (SAP, ERP), CamelCase (GraphQL, OpenShift), and dotted names (Socket.io).
 */
function extractUnknownTerms(job: string, knownNormalized: Set<string>): Map<string, number> {
  const re = /(?<![\p{L}\p{N}])([A-Z]{2,6}s?|[A-Z][a-z]+(?:[A-Z][a-z0-9]*)+|[a-z]+[A-Z][a-zA-Z0-9]*|[A-Za-z]+\.(?:js|io|ts|py|net))(?![\p{L}\p{N}])/gu;
  const counts = new Map<string, number>();
  for (const m of job.matchAll(re)) {
    const term = m[1];
    const n = normalize(term);
    if (UNKNOWN_STOP.has(n) || knownNormalized.has(n)) continue;
    counts.set(term, (counts.get(term) ?? 0) + 1);
  }
  return counts;
}

// --- Skill line suggestion ---------------------------------------------------------

const LABEL_HINTS: Record<SkillCategory | 'other', RegExp> = {
  language: /linguag|language|programa/i,
  frontend: /front|framework|web|biblio|librar/i,
  backend: /back|framework|biblio|librar|api/i,
  mobile: /mobile|framework/i,
  database: /banco|database|dados|data|db|storage|persist/i,
  cloud: /cloud|nuvem|infra|devops|plataforma|platform/i,
  devops: /devops|infra|cloud|ferrament|tool|plataforma/i,
  data: /dados|data|ml|machine|ia|ai|analytic|bibliotec|librar/i,
  testing: /test|qualidade|quality|ferrament|tool/i,
  tool: /ferrament|tool|outros|other|developer/i,
  practice: /metodolog|pr[aá]tica|practice|conceito|concept|outros|other/i,
  office: /inform[aá]tica|office|ferrament|tool|sistema|computa/i,
  admin: /administra|compet[eê]ncia|habilidade|outros|other/i,
  service: /atendimento|cliente|service|compet[eê]ncia|habilidade/i,
  health: /sa[uú]de|hospital|health|compet[eê]ncia|habilidade/i,
  finance: /financ|cont[aá]b|fiscal|compet[eê]ncia|habilidade/i,
  hr: /rh|recursos humanos|pessoal|hr|compet[eê]ncia|habilidade/i,
  sales: /venda|comercial|sales|compet[eê]ncia|habilidade/i,
  logistics: /log[ií]stica|estoque|compet[eê]ncia|habilidade/i,
  soft: /soft|comportament|idioma|language|interpessoa|pessoa|compet[eê]ncia|outros|other/i,
  other: /ferrament|tool|outros|other|tecnolog|technolog|compet[eê]ncia|habilidade/i,
};

const SPOKEN_LANG_RE = /idioma|l[ií]ngua|spoken/i;
const GENERIC_RE = /ferrament|tool|tecnolog|technolog|outros|other|skills?$/i;

function categoryOf(item: string): SkillCategory | null {
  const [first] = countSkills(item).keys();
  return first?.category ?? null;
}

/**
 * Picks the skill line that best fits a keyword:
 * 1. the line already holding most skills of the same category;
 * 2. a line whose label hints at the category;
 * 3. a generic line ("Ferramentas", "Outros"…), never the spoken-languages one for tech skills.
 */
function suggestLine(category: SkillCategory | 'other', lines: SkillLine[]): string | undefined {
  if (!lines.length) return undefined;
  const allowed = category === 'soft' ? lines : lines.filter((l) => !SPOKEN_LANG_RE.test(l.label));
  const pool = allowed.length ? allowed : lines;

  if (category !== 'other') {
    let best: SkillLine | null = null;
    let bestCount = 0;
    for (const l of pool) {
      const count = l.plainItems.filter((it) => categoryOf(it) === category).length;
      if (count > bestCount) {
        best = l;
        bestCount = count;
      }
    }
    if (best) return best.id;
  }

  const hint = LABEL_HINTS[category];
  const hit =
    pool.find((l) => hint.test(l.label) && !(category === 'soft' && /program/i.test(l.label))) ??
    pool.find((l) => GENERIC_RE.test(l.label));
  return (hit ?? pool[pool.length - 1]).id;
}

// --- Résumé hygiene checks -------------------------------------------------------------

export interface AnalyzeOptions {
  /** Name of the LaTeX engine the app compiles with (from CompileService), if any. */
  engine?: string | null;
}

/** Engines that write Unicode text into the PDF on their own (XeTeX / LuaTeX based). */
const UNICODE_ENGINE_RE = /tectonic|xelatex|lualatex/i;

function runChecks(latex: string, plain: string, opts: AnalyzeOptions): AtsCheck[] {
  const code = stripComments(latex);
  const checks: AtsCheck[] = [];
  const hasGlyphMap = /\\pdfgentounicode\s*=\s*1|glyphtounicode/.test(code);
  const unicodeEngine = opts.engine && UNICODE_ENGINE_RE.test(opts.engine);
  if (unicodeEngine || /fontspec/.test(code)) {
    checks.push({
      level: 'ok',
      message: `Compilado com ${opts.engine ?? 'XeTeX/LuaTeX'}: o texto do PDF já sai em Unicode, extraível pelo ATS.${
        hasGlyphMap ? '' : ' Se compilar com pdflatex (ex.: Overleaf), adicione \\input{glyphtounicode} e \\pdfgentounicode=1.'
      }`,
    });
  } else if (hasGlyphMap) {
    checks.push({ level: 'ok', message: 'Mapeamento de glifos (\\pdfgentounicode=1) ativo: o texto do PDF é extraível.' });
  } else {
    checks.push({
      level: 'warn',
      message:
        'Com pdflatex, adicione \\input{glyphtounicode} e \\pdfgentounicode=1 no preâmbulo; sem isso, acentos e ligaduras (fi, fl) podem ser extraídos errado pelo ATS.',
    });
  }
  if (/\\includegraphics/.test(code))
    checks.push({ level: 'warn', message: 'Há imagens (\\includegraphics). ATS ignora imagens; não coloque informação importante nelas.' });
  if (/\\begin\{(multicols|minipage|paracol)\}/.test(code))
    checks.push({ level: 'info', message: 'Layout em colunas detectado. Alguns ATS leem colunas fora de ordem; prefira uma coluna.' });
  if (/\\fa[A-Z]|fontawesome/.test(code))
    checks.push({ level: 'info', message: 'Ícones (fontawesome) não viram texto. Garanta que e-mail/telefone também estejam escritos.' });
  if (/\\textcolor\{white\}|\\color\{white\}/.test(code))
    checks.push({ level: 'warn', message: 'Texto branco detectado. "Keyword stuffing" oculto é detectado por ATS e recrutadores.' });

  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(plain)) checks.push({ level: 'ok', message: 'E-mail encontrado.' });
  else checks.push({ level: 'warn', message: 'Nenhum e-mail encontrado no texto extraído.' });
  if (/(\+?\d[\d\s().-]{8,}\d)/.test(plain)) checks.push({ level: 'ok', message: 'Telefone encontrado.' });
  else checks.push({ level: 'info', message: 'Nenhum telefone encontrado no texto extraído.' });
  if (/linkedin/i.test(latex)) checks.push({ level: 'ok', message: 'LinkedIn encontrado.' });

  const words = plain.split(/\s+/).filter(Boolean).length;
  if (words < 250) checks.push({ level: 'info', message: `Currículo curto (${words} palavras). Mais contexto nas experiências ajuda o ATS.` });
  if (words > 1100) checks.push({ level: 'info', message: `Currículo longo (${words} palavras). Considere reduzir para 1–2 páginas.` });
  return checks;
}

// --- Main ------------------------------------------------------------------------------

export function analyze(latex: string, jobDescription: string, opts: AnalyzeOptions = {}): AtsAnalysis {
  const plainText = latexToPlainText(latex);
  const plainNorm = normalize(plainText);
  const skillLines = detectSkillLines(latex);
  const skillsText = skillLines.map((l) => l.plainItems.join(', ')).join('\n');
  const skillsNorm = normalize(skillsText);

  const segments = segmentJob(jobDescription).map((s) => ({ ...s, skills: countSkills(s.text) }));
  const inResume = countSkills(plainText);
  const inSkills = countSkills(skillsText);
  const structure = parseStructure(latex);
  // Prose = every section that is not a skills/languages list (summary, experience, header…).
  const sectionCounts = structure.map((s) => ({
    title: s.title,
    prose: !SKILL_CONTAINERS.has(s.type),
    counts: countSkills(s.plainText),
    norm: normalize(s.plainText),
  }));
  const hasSections = structure.some((s) => s.type !== 'header');
  const results: KeywordResult[] = [];
  const knownNormalized = new Set(SKILLS.flatMap((e) => e.aliases.map((a) => normalize(a.replace(/^=/, '')))));

  const importanceFor = (count: (seg: (typeof segments)[number]) => number): { total: number; importance: Importance } => {
    let total = 0;
    let best: Importance | null = null;
    for (const seg of segments) {
      const n = count(seg);
      if (!n) continue;
      total += n;
      if (best === null || IMPORTANCE_WEIGHT[seg.importance] > IMPORTANCE_WEIGHT[best]) best = seg.importance;
    }
    return { total, importance: best ?? 'mentioned' };
  };

  /**
   * experience  = appears in prose (summary, experience, projects…)
   * skills-only = appears only in skills/languages sections
   */
  const statusFor = (resumeCount: number, skillsCount: number, proseCount: number): KeywordStatus => {
    if (resumeCount === 0) return 'missing';
    if (!hasSections) return resumeCount > skillsCount ? 'experience' : 'skills-only';
    return proseCount > 0 ? 'experience' : 'skills-only';
  };

  for (const entry of SKILLS) {
    const { total, importance } = importanceFor((seg) => seg.skills.get(entry) ?? 0);
    if (!total) continue;
    const resumeCount = inResume.get(entry) ?? 0;
    const found = sectionCounts.filter((s) => (s.counts.get(entry) ?? 0) > 0);
    const proseCount = found.filter((s) => s.prose).reduce((n, s) => n + (s.counts.get(entry) ?? 0), 0);
    const status = statusFor(resumeCount, inSkills.get(entry) ?? 0, proseCount);
    results.push({
      keyword: entry.name,
      category: entry.category,
      importance,
      jobCount: total,
      resumeCount,
      status,
      known: true,
      suggestedLineId: status === 'missing' ? suggestLine(entry.category, skillLines) : undefined,
      foundIn: found.map((s) => s.title),
    });
  }

  for (const [term, jobCount] of extractUnknownTerms(jobDescription, knownNormalized)) {
    const { importance } = importanceFor((seg) => countTerm(term, '', normalize(seg.text)));
    const resumeCount = countTerm(term, plainText, plainNorm);
    const found = sectionCounts.filter((s) => countTerm(term, '', s.norm) > 0);
    const status = statusFor(resumeCount, countTerm(term, skillsText, skillsNorm), found.filter((s) => s.prose).length);
    results.push({
      keyword: term,
      category: 'other',
      importance,
      jobCount,
      resumeCount,
      status,
      known: false,
      suggestedLineId: status === 'missing' ? suggestLine('other', skillLines) : undefined,
      foundIn: found.map((s) => s.title),
    });
  }

  const order: Record<Importance, number> = { required: 0, mentioned: 1, preferred: 2 };
  results.sort(
    (a, b) => Number(b.known) - Number(a.known) || order[a.importance] - order[b.importance] || b.jobCount - a.jobCount,
  );

  // Score only uses dictionary keywords (unknown terms are noisy suggestions).
  const scored = results.filter((r) => r.known);
  const weight = (r: KeywordResult) => IMPORTANCE_WEIGHT[r.importance] * (1 + Math.log(r.jobCount));
  const total = scored.reduce((acc, r) => acc + weight(r), 0);
  const got = scored.reduce(
    (acc, r) => acc + (r.status === 'experience' ? weight(r) : r.status === 'skills-only' ? weight(r) * 0.85 : 0),
    0,
  );

  return {
    score: total ? Math.round((got / total) * 100) : 0,
    keywords: results,
    skillLines,
    structure: structure.map(({ plainText: _p, ...s }) => s),
    checks: runChecks(latex, plainText, opts),
    plainText,
    stats: {
      words: plainText.split(/\s+/).filter(Boolean).length,
      matched: scored.filter((r) => r.status !== 'missing').length,
      total: scored.length,
    },
  };
}
