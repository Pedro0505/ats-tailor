# ATS Tailor

Adapte seu currículo em **LaTeX** às palavras-chave de cada vaga e aumente a aderência em sistemas de triagem (ATS).

Você cola o currículo e a descrição da vaga. O app mostra o score, quais palavras faltam e onde cada uma aparece. Com um
clique, elas entram no seu `.tex`, mantendo a formatação original. Cada vaga pode ter sua própria versão, sem mexer no
currículo base.

## Funcionalidades

- **Score de aderência** de 0 a 100, ponderado pelos títulos da vaga (Requisitos, Diferenciais…); seções como
  Benefícios são ignoradas.
- **Status de cada palavra-chave:** no texto (resumo, experiência…), só na lista de skills, ou faltando. Mostra também
  em quais seções ela aparece.
- **Edição do LaTeX pela interface:** adicionar, remover e reordenar skills em linhas (`Rótulo: a, b`), grades
  (`tabularx`) e listas (`itemize`), no mesmo estilo do original.
- **Mapa da estrutura:** seções, entradas (empregos, cursos) e bullets identificados automaticamente, com correção
  manual por comentários `% ats: <tipo>`, que não aparecem no PDF.
- **Texto ATS:** o texto que um sistema de triagem extrairia do seu PDF.
- **Checagens do arquivo:** mapeamento de caracteres, imagens, colunas, ícones, texto escondido, contatos.
- **Versões por vaga salvas no seu navegador**, com salvamento automático e backup em `.json`.
- **PDF** compilado no servidor com Tectonic, com prévia e download.
- **Dicionário** com ~230 skills e sinônimos: tecnologia e também administrativo, atendimento, saúde, financeiro, RH,
  vendas e logística.

## Arquitetura

```
my-resume/
├── apps/
│   ├── web/    Next.js 16 · interface + armazenamento no navegador (porta 3000)
│   └── api/    Nest.js 12 · análise, edição do LaTeX, PDF · sem estado (porta 3001)
├── .github/workflows/   CI e deploy na Vercel
├── package.json         scripts que sobem os dois juntos
└── README.md
```

```
Navegador ─────────────────────────────► IndexedDB (versões do currículo, só deste navegador)
   │
   └──► web (Next.js) ──HTTP/JSON──► api (Nest.js, sem estado) ──► Tectonic (PDF)
```

- **A API concentra a lógica** em funções puras e testadas, e **não guarda nada**. Por isso várias pessoas podem usar a
  mesma instância sem verem os dados umas das outras, e ela roda como função *serverless* na Vercel.
- **O web é a interface** e guarda as versões no navegador de cada pessoa.

Detalhes de cada parte:

- [apps/api/README.md](apps/api/README.md): endpoints, algoritmo do score, compilação e segurança, deploy, como
  estender o dicionário.
- [apps/web/README.md](apps/web/README.md): telas, componentes, armazenamento, backup, deploy.

## Requisitos

- **Node.js** 20.9 ou mais recente (testado com o 22 e o 26; a Vercel usa o 22).
- **Um compilador LaTeX**, apenas para gerar o PDF localmente. Recomendado: [Tectonic](https://tectonic-typesetting.github.io/),
  um executável único que baixa os pacotes sob demanda. Também servem MiKTeX, TeX Live ou Docker com `texlive/texlive`.
  Sem compilador, todo o resto funciona normalmente. Na Vercel o Tectonic já vai junto com a API.

## Começando

```powershell
npm run install:all
```

```powershell
npm run dev
```

- Editor: http://localhost:3000
- Guia de uso: http://localhost:3000/como-usar
- API: http://localhost:3001

No primeiro acesso de cada navegador é criado um currículo de exemplo para você testar.

| Script (na raiz) | O que faz |
|---|---|
| `npm run install:all` | Instala as dependências da raiz, da API e do web |
| `npm run dev` | Sobe API e web juntos, com reload automático |
| `npm test` | Roda os testes da API |

## Uso rápido

1. **Importar** um `.tex`, ou colar o currículo no editor.
2. Na aba **Estrutura**, conferir se as seções foram identificadas corretamente.
3. **+ Versão para vaga**, informando empresa e cargo.
4. Colar a descrição da vaga na aba **Vaga & ATS**.
5. Clicar nas palavras em vermelho, ou em **Adicionar N faltando**. Adicione só o que você realmente sabe fazer.
6. Aba **PDF** → **Compilar** → **Baixar PDF**.

O passo a passo completo, com marcações e dicas de ATS, está na página **Como usar** dentro do app.

## Marcações no LaTeX

Comentários que corrigem ou fixam a identificação automática. São opcionais e não aparecem no PDF. O marcador precisa
ficar **sozinho na linha**.

Acima do título, define o tipo da seção:

```latex
% ats: experience
\section*{Onde trabalhei}
```

Acima de um bloco, em qualquer seção, torna só aquele bloco um alvo de palavras-chave:

```latex
% ats: skills
\begin{itemize}
  \item Pacote Office
\end{itemize}
```

Tipos: `summary`, `experience`, `education`, `skills`, `languages`, `projects`, `certifications`, `other`.

## Dados e privacidade

- **Onde ficam:** no navegador de quem usa (IndexedDB). Nada fica salvo no servidor.
- **Backup:** o botão **Backup** baixa todas as versões num `.json`; **Importar** restaura (também em outro navegador).
  Limpar os dados do site apaga as versões, então faça backup antes.
- **O que vai ao servidor:** para analisar e compilar, o LaTeX é enviado à API, que processa e descarta. Nada é
  guardado nem enviado a terceiros.
- **Pacotes TeX:** baixados da internet pelo Tectonic, no build da Vercel (cache) ou na primeira compilação local.

**Migrando da versão anterior** (que guardava em `apps/api/data/resumes.json`): abra o app, clique em **Importar** e
escolha esse arquivo. Todas as versões antigas entram no navegador.

## CI/CD e deploy na Vercel

Três workflows do GitHub Actions em `.github/workflows/`:

| Workflow | Quando roda | O que faz |
|---|---|---|
| `ci.yml` | todo PR e push na `main` | API: lint, tipos, testes · Web: lint, tipos, build |
| `deploy-api.yml` | mudanças em `apps/api/**` | testes → `vercel build` (Nest + Tectonic + cache) → deploy; preview em PR, produção na `main`; smoke test em produção |
| `deploy-web.yml` | mudanças em `apps/web/**` | lint e tipos → `vercel build` → deploy; preview em PR, produção na `main` |

O build roda no runner do GitHub e o resultado pronto é enviado (`vercel deploy --prebuilt`). Os deploys automáticos
pelo Git da Vercel ficam desligados (`git.deploymentEnabled: false`) para não haver deploy em dobro.

### Configuração (uma vez)

1. **Crie o repositório no GitHub** e envie o projeto. Os workflows usam a branch `main`.
2. **Crie dois projetos na Vercel**, por exemplo `ats-tailor-api` e `ats-tailor-web`, com **Root Directory vazio**
   (o CLI roda de dentro de cada pasta). Framework: *Other* para a API e *Next.js* para o web.
3. **Pegue os IDs:** em cada projeto, *Settings → General → Project ID*; o *Team/Org ID* fica em
   *Team Settings → General*. Crie um token em *Account Settings → Tokens*.
4. **Secrets do repositório** (*Settings → Secrets and variables → Actions*):

   | Secret | Valor |
   |---|---|
   | `VERCEL_TOKEN` | o token criado |
   | `VERCEL_ORG_ID` | ID do time/conta |
   | `VERCEL_PROJECT_ID_API` | ID do projeto da API |
   | `VERCEL_PROJECT_ID_WEB` | ID do projeto do web |

5. **Variáveis de ambiente na Vercel:**
   - Projeto **API**: `WEB_ORIGIN` = URL do web em produção, mais o padrão dos previews se quiser, ex.:
     `https://ats-tailor-web.vercel.app,https://ats-tailor-web-*-SEU-TIME.vercel.app`.
   - Projeto **web**: `NEXT_PUBLIC_API_URL` = URL da API em produção (em *Production* e *Preview*).
6. **Primeiro deploy:** faça a API primeiro, para ter a URL dela; depois configure `NEXT_PUBLIC_API_URL` e faça o do
   web. Os dois workflows também podem ser rodados à mão (*Actions → Run workflow*).

**Previews e Deployment Protection:** por padrão a Vercel exige login nos previews. Se os previews do web chamarem
previews da API, desligue a proteção dos previews da API, ou deixe `NEXT_PUBLIC_API_URL` de *Preview* apontando para a
API de produção.

**Limites da Vercel a considerar:** a função da API tem 60 s (`maxDuration`); a compilação para em 50 s. O pacote da
função ocupa ~85 MB de 250 MB (Tectonic 25 MB + cache 44 MB + código). Documentos com pacotes TeX fora do cache baixam
esses pacotes na hora, o que deixa a primeira compilação mais lenta.
