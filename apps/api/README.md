# ATS Tailor — API

Back-end em **Nest.js 12** (ESM, TypeScript). Concentra toda a lógica do produto e **não guarda dados**: os currículos
ficam no navegador de cada pessoa (ver [`../web`](../web/README.md)). A API:

- converte LaTeX no texto que um ATS extrairia do PDF;
- identifica a estrutura do currículo (seções, entradas, bullets, blocos de skills);
- cruza o currículo com a descrição da vaga e calcula o score;
- reescreve o LaTeX (skills e marcações `% ats:`) preservando a formatação;
- compila o PDF com Tectonic, com proteções para documentos de terceiros.

Por não guardar estado, várias pessoas podem usar a mesma instância sem verem os dados umas das outras, e ela roda como
função *serverless* na Vercel.

## Rodando localmente

```powershell
npm install
npm run start:dev
```

A API sobe em http://localhost:3001. Para subir junto com o front, use `npm run dev` na raiz do projeto. Para gerar PDF
localmente, instale o [Tectonic](https://tectonic-typesetting.github.io/) (ou MiKTeX/TeX Live).

| Script | O que faz |
|---|---|
| `npm run start:dev` | Sobe em modo watch |
| `npm run build` / `npm run start:prod` | Compila para `dist/` e roda a versão compilada |
| `npm run build:vercel` | Build da Vercel: `nest build` + Tectonic para Linux + cache de pacotes (só faz algo em Linux x64) |
| `npm test` | Testes unitários (Vitest) |
| `npm run lint` | oxlint |

## Variáveis de ambiente

| Variável | Padrão | Uso |
|---|---|---|
| `PORT` | `3001` | Porta HTTP (local) |
| `WEB_ORIGIN` | `http://localhost:3000` | Origens liberadas no CORS, separadas por vírgula. `*` vale como curinga dentro do host, ex.: `https://ats-tailor-web-*.vercel.app` para previews |
| `LATEX_ENGINE` | detecção automática | Força `tectonic`, `pdflatex`, `xelatex` ou `docker`. Na Vercel, só `tectonic` é considerado |
| `LATEX_SAFE_MODE` | ligado | `off` desliga a verificação de segurança do LaTeX. Só faz sentido para uso pessoal, nunca num servidor público |
| `TECTONIC_PATH` | — | Caminho de um binário do Tectonic específico |
| `TECTONIC_CACHE_DIR` | — | Pasta do cache de pacotes do Tectonic |
| `LATEX_DOCKER_IMAGE` | `texlive/texlive:latest` | Imagem usada quando o compilador é Docker |
| `TECTONIC_VERSION` / `TECTONIC_SHA256` | `0.17.0` / — | Usadas pelo `build:vercel`: versão baixada e, opcionalmente, o hash esperado do arquivo |

## Organização

```
api/index.js              entrada da função na Vercel (reaproveita o app entre requisições)
vercel.json               build, função (60 s) e rewrite de todas as rotas para ela
scripts/
├── vendor-tectonic.mjs   baixa o Tectonic Linux e pré-aquece o cache (build da Vercel)
└── warmup/*.tex          documentos usados no aquecimento (dados fictícios)
src/
├── main.ts               servidor local
├── app.setup.ts          criação do app compartilhada: CORS, limite de body (2 MB)
├── app.module.ts         controllers e services (sem banco, sem estado)
├── latex/                tudo que lê ou reescreve LaTeX (funções puras)
│   ├── latex-utils.ts    comentários, grupos {…}, escape, normalização
│   ├── latex-to-text.ts  LaTeX → texto que o ATS vê
│   ├── sections.ts       seções, tipos automáticos e marcações % ats:
│   ├── structure.ts      entradas, bullets e blocos dentro de cada seção
│   ├── skill-lines.ts    linhas "Rótulo: a, b, c" + operações add/remove/set
│   └── skill-blocks.ts   grades (tabular/tabularx) e listas (itemize)
├── ats/
│   ├── skills-dictionary.ts  ~230 skills com sinônimos e categorias
│   ├── ats-analyzer.ts       score, status por palavra, checagens do arquivo
│   └── ats.controller.ts     /ats/analyze e /latex/*
├── compile/
│   ├── compile.service.ts    detecção do compilador, cache, ambiente mínimo, tempo limite
│   ├── latex-safety.ts       verificação de segurança do LaTeX
│   └── compile.controller.ts /compile
├── resumes/              currículo de exemplo e GET /sample
└── __fixtures__/         currículos de teste (dados fictícios)
```

## Endpoints

Todos recebem e devolvem JSON, exceto `POST /compile`, que devolve o PDF. Nenhum guarda nada.

| Método | Rota | Body | Retorno |
|---|---|---|---|
| `GET` | `/sample` | — | `{ name, latex }`: currículo de exemplo, para o primeiro acesso de um navegador |
| `POST` | `/ats/analyze` | `{ latex, jobDescription }` | `AtsAnalysis` (abaixo) |
| `POST` | `/latex/apply` | `{ latex, ops: SkillOp[] }` | `{ latex }` |
| `POST` | `/latex/section-type` | `{ latex, sectionId, type \| null }` | `{ latex }` com a marcação gravada ou removida |
| `POST` | `/latex/pin-sections` | `{ latex }` | `{ latex }` com todas as identificações automáticas gravadas |
| `GET` | `/compile/status` | — | `{ available, engine, hint }` |
| `POST` | `/compile` | `{ latex }` (até 300 KB) | `application/pdf`; `422` se o LaTeX falhar ou for recusado pela segurança; `503` sem compilador |

`AtsAnalysis`:

```ts
{
  score: number;                 // 0–100
  keywords: {
    keyword: string;
    category: string;            // language, backend, admin, finance, soft…
    importance: 'required' | 'mentioned' | 'preferred';
    status: 'experience' | 'skills-only' | 'missing';
    jobCount: number;            // vezes na vaga
    resumeCount: number;         // vezes no currículo
    foundIn: string[];           // títulos das seções onde aparece
    known: boolean;              // false = termo fora do dicionário (não conta no score)
    suggestedLineId?: string;    // linha de skills sugerida, quando falta
  }[];
  skillLines: SkillLine[];       // alvos de palavras-chave (inline, grid ou list)
  structure: StructureSection[]; // mapa do currículo
  checks: { level: 'ok' | 'warn' | 'info'; message: string }[];
  plainText: string;             // texto que o ATS vê
  stats: { words: number; matched: number; total: number };
}
```

`SkillOp`:

```ts
| { type: 'add';        lineId: string; value: string }    // texto puro, o LaTeX é escapado automaticamente
| { type: 'remove';     lineId: string; value: string }
| { type: 'set';        lineId: string; items: string[] }  // substitui/reordena todos os itens
| { type: 'createLine'; label: string;  items: string[] }  // nova linha copiando o estilo da última
```

## Como a análise funciona

1. **Texto ATS:** `latexToPlainText` remove preâmbulo, comentários e comandos de layout, e mantém o conteúdo dos argumentos.
2. **Seções:** `parseSections` encontra `\section`, `\section*` e qualquer comando `*section`. O tipo vem de uma
   marcação `% ats: <tipo>` acima do título; sem marcação, é adivinhado pelo título (PT/EN).
3. **Vaga:** a descrição é dividida pelos títulos. "Requisitos" vale peso 3, texto sem título vale 2, "Diferenciais"
   vale 1, e "Benefícios", "Sobre nós" e semelhantes são ignorados.
4. **Matching:** cada sinônimo do dicionário vira uma regex, sem diferenciar acento e maiúscula. O casamento mais longo
   vence ("faturamento de convênios" não conta também como "Faturamento"). Plurais em `-s/-es/-ções` também casam.
   Sinônimos com prefixo `=` diferenciam maiúscula, para palavras ambíguas como `Go`, `R`, `REST` e `Word`.
5. **Status:** `experience` se a palavra aparece em alguma seção de texto (resumo, experiência…); `skills-only` se
   aparece só em seções de Skills/Idiomas; `missing` se não aparece.
6. **Score:** média ponderada pelo peso × (1 + ln(ocorrências na vaga)). `skills-only` vale 85%. Termos fora do
   dicionário não entram na conta.

## Compilação do PDF

**Ordem de detecção:** `tectonic` → `pdflatex` → `xelatex` → Docker. Na Vercel é só o Tectonic empacotado.

**Na Vercel:**
- O build (`npm run build:vercel`, em Linux x64) baixa o Tectonic 0.17 estático (`x86_64-unknown-linux-musl`) e
  compila os documentos de `scripts/warmup/`, guardando os pacotes TeX usados em `vendor/tectonic-cache` (~44 MB).
- Binário e cache vão dentro da função (`includeFiles`). Na primeira requisição de cada instância, o cache é copiado
  para `/tmp`, que é gravável. Pacotes que não estão nele são baixados na hora.
- Testado numa simulação em Docker (código só leitura, `/tmp` gravável, sem rede): o currículo de exemplo compila em
  ~1 s numa instância nova e em ~0,75 s nas seguintes.

**Compatibilidade com Tectonic (XeTeX):** antes de compilar, a API acrescenta um trecho que:
- transforma `\pdfglyphtounicode` e `\pdfgentounicode`, exclusivos do pdflatex, em comandos vazios;
- mapeia `—`, `–`, aspas curvas, `•`, `…` e `€` para os comandos LaTeX equivalentes. Sem isso, templates com
  `\usepackage[T1]{fontenc}` perdem esses caracteres no PDF; é o mesmo que o `inputenc` faz no pdflatex.

O `.tex` do usuário não é alterado.

### Segurança

Compilar LaTeX de terceiros é executar código deles no servidor. Camadas aplicadas:

1. **Verificação do documento (`latex-safety.ts`).** Recusa:
   - comandos de arquivo (`\input`, `\include`, `\includegraphics`, `\usepackage`…) cujo argumento não seja um nome
     simples (sem `/`, `\`, `..` ou macros);
   - a forma `\input arquivo`, sem chaves;
   - primitivas que leem ou gravam arquivos ou montam nomes de comando (`\openin`, `\read`, `\csname`, `\scantokens`,
     `\catcode`, `\write18`…).

   Testado: o `--untrusted` do Tectonic sozinho **não** impede `\input{/caminho/absoluto}`.
2. **Ambiente mínimo:** o Tectonic roda só com `PATH`, `HOME` e o cache, sem as variáveis da função (credenciais etc.).
3. **`--untrusted`:** desliga shell escape e outros recursos inseguros do Tectonic.
4. **Limites:** 300 KB por documento e 50 s de compilação na Vercel (a função tem 60 s).

É uma defesa em camadas, não um sandbox completo. A API não guarda segredos nem dados de usuários, o que limita o dano
de um eventual escape.

## Deploy na Vercel

O workflow [`deploy-api.yml`](../../.github/workflows/deploy-api.yml) faz o build no runner do GitHub (Linux) e envia o
resultado pronto (`vercel deploy --prebuilt`). Configuração do projeto na Vercel:

- **Root Directory:** vazio. O CLI roda de dentro de `apps/api`; preencher o campo faz o caminho duplicar.
- **Framework Preset:** Other (o `vercel.json` já define `"framework": null`).
- **Node.js:** 22.x (também em `engines`).
- **Variável `WEB_ORIGIN`:** a URL de produção do web, mais o padrão dos previews se quiser, ex.:
  `https://ats-tailor-web.vercel.app,https://ats-tailor-web-*-SEU-TIME.vercel.app`.
- **Deployment Protection:** se os previews do *web* forem chamar previews da *API*, desligue a proteção dos previews
  da API ou aponte os previews do web para a API de produção.

## Estendendo

- **Nova skill ou sinônimo:** adicione em `src/ats/skills-dictionary.ts`. Use `s(nome, categoria, ...sinônimos)`, ou
  `cs(...)` / prefixo `=` para casar diferenciando maiúscula.
- **Nova categoria:** inclua no tipo `SkillCategory` e em `LABEL_HINTS` (`ats-analyzer.ts`), que define para qual
  linha de skills a palavra é sugerida.
- **Título de seção não reconhecido:** ajuste `AUTO_RULES` em `src/latex/sections.ts`.
- **Template com comandos próprios:** comandos com 2+ argumentos viram entradas automaticamente. Para nomes conhecidos
  sem `\newcommand` no arquivo, adicione em `KNOWN_ENTRY_COMMANDS` (`structure.ts`).
- **Pacote TeX que precisa estar sempre no cache da Vercel:** use-o num arquivo de `scripts/warmup/`.

## Testes

```powershell
npm test
```

São 28 testes em `src/**/*.spec.ts`. Eles cobrem a extração de texto, os três formatos de skills, as marcações
`% ats:`, a estrutura em dois templates (incluindo o Jake's Resume), o score, a checagem por compilador e a verificação
de segurança (13 ataques bloqueados, currículos reais aceitos). Os currículos de teste usam dados fictícios.
