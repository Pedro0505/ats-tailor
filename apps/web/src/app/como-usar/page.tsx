import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Como usar · ATS Tailor',
  description: 'Guia do ATS Tailor: adapte seu currículo LaTeX às palavras-chave de cada vaga.',
};

const TOC = [
  { id: 'visao-geral', label: 'Visão geral' },
  { id: 'passo-a-passo', label: 'Passo a passo' },
  { id: 'abas', label: 'As abas' },
  { id: 'score', label: 'Como o score funciona' },
  { id: 'estrutura', label: 'Estrutura e marcações' },
  { id: 'formatos', label: 'Formatos de skills' },
  { id: 'pdf', label: 'Gerar o PDF' },
  { id: 'dicas', label: 'Boas práticas de ATS' },
  { id: 'problemas', label: 'Problemas comuns' },
];

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 border-t border-line pt-8">
      <h2 className="mb-4 text-xl font-semibold tracking-tight">{title}</h2>
      <div className="space-y-4 text-[15px] leading-relaxed">{children}</div>
    </section>
  );
}

function Code({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto rounded-lg border border-line bg-muted px-4 py-3 font-mono text-[13px] leading-snug">
      <code>{children}</code>
    </pre>
  );
}

function C({ children }: { children: ReactNode }) {
  return <code className="rounded bg-muted px-1 py-0.5 font-mono text-[13px]">{children}</code>;
}

function Note({ tone = 'info', children }: { tone?: 'info' | 'warn'; children: ReactNode }) {
  return (
    <div
      className={
        tone === 'warn'
          ? 'rounded-lg border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-warn'
          : 'rounded-lg border border-accent/30 bg-accent/10 px-4 py-3 text-sm'
      }
    >
      {children}
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-4">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-semibold text-white">
        {n}
      </span>
      <div className="min-w-0 space-y-2 pt-0.5">
        <h3 className="font-semibold">{title}</h3>
        <div className="space-y-2 text-[15px] text-fg/90">{children}</div>
      </div>
    </li>
  );
}

function Chip({ dot, cls, children }: { dot: string; cls: string; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${cls}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {children}
    </span>
  );
}

export default function HowToUse() {
  return (
    <div className="min-h-screen bg-canvas">
      <header className="sticky top-0 z-10 border-b border-line bg-surface/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5">
          <Link href="/" className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-accent text-xs font-bold text-white">CV</span>
            <span className="font-semibold">ATS Tailor</span>
          </Link>
          <span className="text-subtle">/</span>
          <span className="text-sm text-subtle">Como usar</span>
          <Link
            href="/"
            className="ml-auto rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-white hover:bg-accent-strong"
          >
            Abrir o editor
          </Link>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-10 lg:grid-cols-[200px_1fr]">
        <nav aria-label="Nesta página" className="hidden lg:block">
          <div className="sticky top-20 space-y-1 text-sm">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-subtle">Nesta página</p>
            {TOC.map((t) => (
              <a key={t.id} href={`#${t.id}`} className="block rounded px-2 py-1 text-subtle hover:bg-muted hover:text-fg">
                {t.label}
              </a>
            ))}
          </div>
        </nav>

        <main className="min-w-0 max-w-3xl space-y-10">
          <div className="space-y-3">
            <h1 className="text-3xl font-bold tracking-tight">Como usar o ATS Tailor</h1>
            <p className="text-lg text-subtle">
              Cole seu currículo em LaTeX, cole a descrição de uma vaga e veja quais palavras-chave faltam. Com um clique
              elas entram no seu <C>.tex</C>, mantendo a formatação.
            </p>
          </div>

          <Section id="visao-geral" title="Visão geral">
            <p>
              Sistemas de triagem (ATS) leem o texto do seu PDF e procuram as palavras da vaga. Quanto mais termos da vaga
              aparecem no currículo, especialmente os requisitos, melhor a classificação. O ATS Tailor faz três coisas:
            </p>
            <ul className="list-disc space-y-1.5 pl-6">
              <li>
                <strong>Compara</strong> a vaga com o currículo e dá um score de 0 a 100.
              </li>
              <li>
                <strong>Edita o LaTeX</strong> para você: adiciona, remove e reordena skills sem quebrar o layout.
              </li>
              <li>
                <strong>Guarda versões no seu navegador</strong>: um currículo base e uma cópia adaptada para cada vaga.
                Nada fica salvo no servidor.
              </li>
            </ul>
            <p>
              A tela é dividida em duas partes: à esquerda fica o <strong>editor LaTeX</strong>, que você pode editar
              livremente; à direita ficam as <strong>abas</strong> de análise. Tudo é salvo automaticamente.
            </p>
          </Section>

          <Section id="passo-a-passo" title="Passo a passo">
            <ol className="space-y-6">
              <Step n={1} title="Coloque seu currículo">
                <p>
                  Clique em <strong>Importar</strong> no topo e escolha seu <C>.tex</C>, ou cole o conteúdo direto no editor da esquerda. Na
                  primeira vez já existe um currículo de exemplo, que você pode usar para testar.
                </p>
              </Step>
              <Step n={2} title="Confira a estrutura">
                <p>
                  Abra a aba <strong>Estrutura</strong> e veja se cada seção foi identificada com o tipo certo (Resumo,
                  Experiência, Skills…). Se alguma estiver errada, troque o tipo no seletor da seção.{' '}
                  <a href="#estrutura" className="text-accent hover:underline">
                    Mais sobre estrutura
                  </a>
                  .
                </p>
              </Step>
              <Step n={3} title="Crie uma versão para a vaga">
                <p>
                  Clique em <strong>+ Versão para vaga</strong> e informe empresa e cargo. Isso copia o currículo atual e
                  mantém o original intacto. Use o seletor no topo para alternar entre versões.
                </p>
              </Step>
              <Step n={4} title="Cole a descrição da vaga">
                <p>
                  Na aba <strong>Vaga &amp; ATS</strong>, cole a descrição completa. Mantenha os títulos da vaga
                  (“Requisitos”, “Diferenciais”, “Benefícios”…): eles definem o peso de cada palavra.
                </p>
              </Step>
              <Step n={5} title="Adicione o que falta">
                <p>
                  Palavras em vermelho estão faltando. Clique numa delas e escolha em qual linha de skills ela deve entrar,
                  ou use <strong>Adicionar N faltando</strong> para incluir todos os requisitos de uma vez.
                </p>
                <Note tone="warn">
                  Só adicione o que você realmente sabe fazer. Recrutadores fazem perguntas sobre o que está no currículo.
                </Note>
              </Step>
              <Step n={6} title="Gere o PDF">
                <p>
                  Na aba <strong>PDF</strong>, clique em <strong>Compilar</strong>, confira a prévia e use{' '}
                  <strong>Baixar PDF</strong>. Se preferir, use <strong>Baixar .tex</strong> e compile em outro lugar
                  (ex.: Overleaf).
                </p>
              </Step>
            </ol>
          </Section>

          <Section id="abas" title="As abas">
            <dl className="grid gap-4 sm:grid-cols-2">
              {[
                ['Vaga & ATS', 'Descrição da vaga, score, palavras-chave por prioridade e checagens de compatibilidade do arquivo.'],
                ['Estrutura', 'Mapa do currículo: seções com tipo, entradas (empregos, cursos) e bullets. Clique num item para selecioná-lo no editor.'],
                ['Skills', 'Cada linha, grade ou lista de skills, com os itens em chips: adicionar, remover, reordenar e priorizar os itens da vaga.'],
                ['Texto ATS', 'O texto que um ATS extrairia do seu PDF, com as palavras da vaga destacadas. Se algo não aparece aqui, o ATS também não vê.'],
                ['PDF', 'Compila o LaTeX no servidor e mostra a prévia, com botão para baixar.'],
              ].map(([t, d]) => (
                <div key={t} className="rounded-lg border border-line bg-surface p-4">
                  <dt className="font-semibold">{t}</dt>
                  <dd className="mt-1 text-sm text-subtle">{d}</dd>
                </div>
              ))}
            </dl>
          </Section>

          <Section id="score" title="Como o score funciona">
            <p>Cada palavra-chave da vaga recebe uma cor de acordo com onde ela aparece no seu currículo:</p>
            <div className="flex flex-wrap gap-2">
              <Chip dot="bg-good" cls="border-good/30 bg-good-soft text-good">No texto (resumo, experiência…)</Chip>
              <Chip dot="bg-warn" cls="border-warn/30 bg-warn-soft text-warn">Só na lista de skills</Chip>
              <Chip dot="bg-bad" cls="border-bad/30 bg-bad-soft text-bad">Faltando</Chip>
            </div>
            <p>O peso de cada palavra depende do título da vaga em que ela aparece:</p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-subtle">
                  <tr className="border-b border-line">
                    <th className="py-2 pr-4 font-medium">Parte da vaga</th>
                    <th className="py-2 pr-4 font-medium">Exemplos de título</th>
                    <th className="py-2 font-medium">Peso</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-line">
                    <td className="py-2 pr-4">Requisitos</td>
                    <td className="py-2 pr-4">Requisitos, Qualificações, O que você precisa, Requirements</td>
                    <td className="py-2">3</td>
                  </tr>
                  <tr className="border-b border-line">
                    <td className="py-2 pr-4">Mencionadas</td>
                    <td className="py-2 pr-4">Texto sem título, Atividades, Responsabilidades</td>
                    <td className="py-2">2</td>
                  </tr>
                  <tr className="border-b border-line">
                    <td className="py-2 pr-4">Diferenciais</td>
                    <td className="py-2 pr-4">Diferenciais, Desejável, Nice to have</td>
                    <td className="py-2">1</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-4">Ignoradas</td>
                    <td className="py-2 pr-4">Benefícios, Sobre nós, Salário, Local</td>
                    <td className="py-2">—</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p>
              Palavras “só na lista de skills” valem 85% do peso. Citar a skill numa experiência, com contexto e resultado,
              vale mais para o ATS e para quem lê. O app avisa quando um requisito aparece só na lista.
            </p>
            <p>
              Em <strong>Outros termos detectados</strong> aparecem siglas e nomes técnicos que não estão no dicionário (ex.:
              OpenShift). Eles não contam no score; confira se fazem sentido antes de adicionar.
            </p>
            <p className="text-sm text-subtle">
              O dicionário cobre tecnologia e também administrativo, atendimento, saúde, financeiro, RH, vendas e
              logística, com sinônimos, plurais e acentos (“relatório” = “relatórios”, “autorização” = “autorizações”).
            </p>
          </Section>

          <Section id="estrutura" title="Estrutura e marcações">
            <p>
              O app identifica sozinho as seções pelo título e dá um tipo a cada uma. O tipo decide duas coisas: em quais
              seções as palavras-chave podem ser adicionadas (Skills e Idiomas) e o que conta como “no texto” (todas as
              outras).
            </p>
            <p>
              Quando a identificação erra, ou quando o título é diferente do comum, corrija na aba <strong>Estrutura</strong>.
              O app grava um comentário acima do título da seção:
            </p>
            <Code>{`% ats: experience
\\section*{Onde trabalhei}`}</Code>
            <p>
              Comentários não aparecem no PDF e funcionam em qualquer compilador, inclusive no Overleaf. Você também pode
              escrevê-los à mão. O botão <strong>Fixar identificações</strong> grava de uma vez todas as identificações
              automáticas, para você revisar no próprio <C>.tex</C>.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-subtle">
                  <tr className="border-b border-line">
                    <th className="py-2 pr-4 font-medium">Marcação</th>
                    <th className="py-2 font-medium">Efeito</th>
                  </tr>
                </thead>
                <tbody className="align-top">
                  {[
                    ['% ats: summary', 'Resumo / Objetivo'],
                    ['% ats: experience', 'Experiência'],
                    ['% ats: education', 'Formação'],
                    ['% ats: skills', 'Skills / Competências: recebe palavras-chave'],
                    ['% ats: languages', 'Idiomas: recebe palavras-chave'],
                    ['% ats: projects', 'Projetos'],
                    ['% ats: certifications', 'Cursos / Certificações'],
                    ['% ats: other', 'Outros'],
                  ].map(([m, e]) => (
                    <tr key={m} className="border-b border-line">
                      <td className="py-2 pr-4">
                        <C>{m}</C>
                      </td>
                      <td className="py-2">{e}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              <strong>Marcar só um bloco.</strong> <C>% ats: skills</C> sozinho numa linha, acima de uma linha, grade ou
              lista, transforma só aquele bloco num alvo de palavras-chave, mesmo dentro de outra seção:
            </p>
            <Code>{`\\section*{Informações Adicionais}
% ats: skills
\\begin{itemize}
    \\item Pacote Office
    \\item Excel avançado
\\end{itemize}`}</Code>
            <p>
              <strong>Entradas e bullets.</strong> Comandos seus com 2 ou mais argumentos, definidos no preâmbulo, viram{' '}
              <em>entradas</em> (ex.: <C>{'\\experiencia{Empresa}{Período}{Cargo}{…}'}</C>). Cada <C>\item</C>, ou comando de
              1 argumento que usa <C>\item</C> (como <C>\resumeItem</C>), vira um <em>bullet</em> da entrada acima dele.
            </p>
          </Section>

          <Section id="formatos" title="Formatos de skills reconhecidos">
            <p>Dentro de uma seção de Skills, o app entende três formatos e reescreve cada um no mesmo estilo:</p>
            <h3 className="font-semibold">Linhas com rótulo</h3>
            <Code>{`\\textbf{Linguagens}{: TypeScript, Python, SQL} \\\\
\\textbf{Cloud:} AWS, GCP \\\\
Ferramentas: Git, Docker`}</Code>
            <h3 className="font-semibold">Grade (tabular / tabularx)</h3>
            <Code>{`\\begin{tabularx}{\\textwidth}{@{}X X@{}}
\\textbullet\\ Atendimento ao público &
\\textbullet\\ Rotinas administrativas \\\\
\\end{tabularx}`}</Code>
            <p className="text-sm text-subtle">
              Ao adicionar itens, o app mantém o marcador (<C>\textbullet</C>), o número de colunas e o espaçamento entre
              as linhas.
            </p>
            <h3 className="font-semibold">Lista (itemize)</h3>
            <Code>{`\\begin{itemize}
    \\item Pacote Office
    \\item Atendimento ao cliente
\\end{itemize}`}</Code>
          </Section>

          <Section id="pdf" title="Gerar o PDF">
            <p>
              O servidor compila com o primeiro compilador que encontrar: <strong>Tectonic</strong> (recomendado),
              pdflatex, xelatex ou Docker com a imagem <C>texlive/texlive</C>.
            </p>
            <ul className="list-disc space-y-1.5 pl-6">
              <li>
                Por segurança, o servidor recusa documentos que leiam arquivos fora do próprio documento (ex.:{' '}
                <C>{'\\input{/caminho/absoluto}'}</C>) ou montem comandos dinamicamente (<C>\csname</C>,{' '}
                <C>\catcode</C>…). Currículos normais não usam nada disso; se precisar, compile localmente ou no Overleaf.
              </li>
              <li>
                Rodando localmente, a primeira compilação com o Tectonic leva 1–2 minutos, porque ele baixa os pacotes TeX.
                As seguintes levam poucos segundos. Na versão publicada, os pacotes mais comuns já vêm pré-carregados.
              </li>
              <li>
                Se a compilação falhar, o log aparece abaixo do botão. O erro normalmente está nas últimas linhas, perto de{' '}
                <C>!</C>.
              </li>
              <li>
                Vai compilar com <strong>pdflatex</strong> (ex.: Overleaf)? Adicione ao preâmbulo as linhas abaixo; sem
                elas, acentos e ligaduras (“fi”, “fl”) podem ser extraídos errado pelo ATS:
              </li>
            </ul>
            <Code>{`\\input{glyphtounicode}
\\pdfgentounicode=1`}</Code>
          </Section>

          <Section id="dicas" title="Boas práticas de ATS">
            <ul className="list-disc space-y-1.5 pl-6">
              <li>
                <strong>Use os termos exatos da vaga.</strong> Se a vaga diz “Excel avançado”, prefira isso a só “Pacote
                Office”.
              </li>
              <li>
                <strong>Coloque as palavras-chave em frases.</strong> “Elaborei relatórios mensais no Excel para 3 setores”
                vale mais do que “Excel” solto na lista.
              </li>
              <li>
                <strong>Prefira uma coluna.</strong> Layouts em várias colunas podem ser lidos fora de ordem.
              </li>
              <li>
                <strong>Não coloque informação só em imagens ou ícones.</strong> Escreva e-mail e telefone por extenso.
              </li>
              <li>
                <strong>Não esconda palavras</strong> (texto branco ou minúsculo). ATS e recrutadores detectam isso.
              </li>
              <li>
                <strong>Confira a aba Texto ATS</strong> antes de enviar: é a melhor aproximação do que o sistema lê.
              </li>
            </ul>
          </Section>

          <Section id="problemas" title="Problemas comuns">
            <div className="space-y-4">
              {[
                [
                  '“Nenhuma linha de skills detectada”',
                  'A seção de skills não foi reconhecida. Na aba Estrutura, mude o tipo da seção para “Skills / Competências”, ou adicione % ats: skills acima do bloco.',
                ],
                [
                  'Uma palavra foi para a linha errada',
                  'Remova-a na aba Skills e adicione de novo, escolhendo a linha no menu da palavra. O app sugere a linha que já tem skills parecidas.',
                ],
                [
                  'Uma seção foi classificada errado',
                  'Troque o tipo na aba Estrutura. Para voltar à detecção automática, escolha “Automático”.',
                ],
                [
                  'Minhas versões sumiram / quero usar em outro computador',
                  'As versões ficam só neste navegador. Use “Backup” no topo para baixar todas num arquivo .json, e “Importar” para restaurá-las em outro navegador. Limpar os dados do site apaga as versões: faça backup antes.',
                ],
                [
                  '“Não foi possível conectar à API”',
                  'A API não está respondendo. Rodando localmente, use npm run dev na raiz do projeto e recarregue a página. Suas versões continuam salvas no navegador.',
                ],
                [
                  'O PDF não compila',
                  'Veja o log na aba PDF. Se nenhum compilador for encontrado, instale o Tectonic e clique em “Verificar de novo”.',
                ],
              ].map(([q, a]) => (
                <div key={q} className="rounded-lg border border-line bg-surface p-4">
                  <p className="font-semibold">{q}</p>
                  <p className="mt-1 text-sm text-subtle">{a}</p>
                </div>
              ))}
            </div>
          </Section>

          <div className="border-t border-line pt-8">
            <Link href="/" className="inline-flex rounded-md bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-strong">
              Abrir o editor
            </Link>
          </div>
        </main>
      </div>
    </div>
  );
}
