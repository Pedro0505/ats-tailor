# ATS Tailor — Web

Front-end em **Next.js 16** (App Router, React 19, TypeScript, Tailwind CSS 4). É a interface do produto: editor de
LaTeX, análise da vaga, edição de skills, mapa da estrutura e prévia do PDF.

**Os currículos ficam no navegador de quem usa** (IndexedDB), nunca no servidor. A lógica (análise, edição do LaTeX,
compilação) fica na [API](../api/README.md), que não guarda nada.

## Rodando

A API precisa estar no ar (porta 3001). O jeito mais simples é subir os dois juntos, na raiz do projeto:

```powershell
npm run dev
```

Só o front:

```powershell
npm install
npm run dev
```

Abra http://localhost:3000.

| Script | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` / `npm start` | Build de produção e servidor |
| `npm run lint` | ESLint |

## Variáveis de ambiente

| Variável | Padrão | Uso |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | `http://localhost:3001` | Endereço da API. É gravado no build: mudar exige novo build |

A origem do web precisa estar em `WEB_ORIGIN` na API (CORS).

## Páginas

| Rota | Conteúdo |
|---|---|
| `/` | O editor (`Workspace`) |
| `/como-usar` | Guia de uso completo |

## Organização

```
src/
├── app/
│   ├── layout.tsx           fontes, metadados, lang="pt-BR"
│   ├── globals.css          tokens de cor (claro/escuro) e tema do Tailwind
│   ├── page.tsx             página principal → <Workspace />
│   └── como-usar/page.tsx   guia de uso
├── components/
│   ├── Workspace.tsx        estado da tela: versão atual, autosave, análise, abas, ações
│   ├── SplitPane.tsx        divisória arrastável entre editor e abas
│   ├── LatexEditor.tsx      CodeMirror com syntax de LaTeX; selecionar intervalo de linhas
│   ├── AtsPanel.tsx         aba "Vaga & ATS": descrição, score, chips das palavras
│   ├── StructurePanel.tsx   aba "Estrutura": seções, tipos, entradas e bullets
│   ├── SkillsPanel.tsx      aba "Skills": chips por linha/grade/lista
│   ├── TextPanel.tsx        aba "Texto ATS": texto extraído com destaques
│   ├── PdfPanel.tsx         aba "PDF" + card de checagens
│   └── ui.tsx               Button, Card, Modal, estilos de input
└── lib/
    ├── api.ts               tipos compartilhados com a API + cliente HTTP
    └── storage.ts           versões no IndexedDB, backup, sincronização entre abas
```

## Armazenamento (`lib/storage.ts`)

- **Onde:** banco IndexedDB `ats-tailor`, tabela `resumes`, no navegador. Cada pessoa só vê o que está no próprio
  navegador, e nada vai para o servidor.
- **Primeiro acesso:** sem versões salvas, o app busca o modelo em `GET /sample` e cria o "Currículo base". Se a API
  estiver fora do ar, nada é gravado (para não ficar um currículo vazio para sempre) e o usuário pode usar "Importar".
- **Backup:** o botão "Backup" baixa todas as versões num `.json`. "Importar" aceita `.tex` ou esse `.json`, e também
  o formato antigo do servidor (`apps/api/data/resumes.json`). Na importação, se o mesmo `id` já existir, vence o
  `updatedAt` mais recente, então reimportar não duplica.
- **Várias abas:** as alterações são avisadas às outras abas via `BroadcastChannel`. Uma aba sem edições pendentes
  recarrega a versão alterada; com edições pendentes, mantém as suas.
- **Sem IndexedDB** (algumas janelas privadas, ou banco bloqueado por mais de 4 s): usa a memória e avisa que os dados
  serão perdidos ao recarregar.
- **Limites:** os dados somem se o usuário limpar os dados do site, e não passam de um navegador/computador para outro
  sem backup.

## Como funciona

- **Estado:** `Workspace` guarda o LaTeX, a descrição da vaga e a última análise, sem biblioteca de estado. A versão
  aberta por último e o tamanho da divisória ficam no `localStorage`.
- **Análise ao vivo:** cada alteração no editor ou na vaga dispara `POST /ats/analyze` após 350 ms sem digitar. A
  requisição anterior é cancelada (`AbortController`).
- **Autosave:** as alterações são gravadas no IndexedDB 1 s depois da última edição. Um contador de revisão evita
  marcar como "Salvo" algo editado durante o salvamento. Ao trocar de versão, exportar backup ou fechar a aba, o que
  estiver pendente é gravado antes.
- **Edições estruturadas:** adicionar uma skill, mudar o tipo de uma seção etc. mandam o LaTeX atual para a API e
  substituem o conteúdo do editor pelo LaTeX devolvido. O editor continua sendo a fonte da verdade.
- **Navegação no código:** clicar em seções, entradas, bullets ou linhas de skills seleciona o trecho no editor.
- **Tema:** as cores são tokens CSS em `globals.css` (`--accent`, `--good`, `--warn`, `--bad`…) com variante escura via
  `prefers-color-scheme`. Use as classes do Tailwind ligadas a eles (`bg-surface`, `text-subtle`, `border-line`…).

## Deploy na Vercel

O workflow [`deploy-web.yml`](../../.github/workflows/deploy-web.yml) faz o build no runner do GitHub e envia o
resultado pronto (`vercel deploy --prebuilt`). No projeto da Vercel:

- **Root Directory:** vazio (o CLI roda de dentro de `apps/web`).
- **Framework Preset:** Next.js.
- **Variável `NEXT_PUBLIC_API_URL`:** URL da API de produção, em *Production* e em *Preview*.

## Adicionando uma aba

1. Crie o componente em `src/components/` recebendo `analysis` (e callbacks, se ele editar algo).
2. Adicione a aba em `TABS` e renderize o componente em `Workspace.tsx`.
3. Se precisar de dados novos, inclua o campo no retorno de `/ats/analyze` na API e no tipo `AtsAnalysis` em
   `src/lib/api.ts`.

## Observação sobre o Next.js 16

Esta versão do Next traz mudanças em relação às anteriores. A documentação da versão instalada está em
`node_modules/next/dist/docs/`; consulte-a antes de usar APIs do framework (ver `AGENTS.md`).
