/** Starter résumé shown on first run. ATS-friendly single-column layout. */
export const SAMPLE_RESUME = String.raw`\documentclass[letterpaper,11pt]{article}

\usepackage[empty]{fullpage}
\usepackage{titlesec}
\usepackage[usenames,dvipsnames]{color}
\usepackage{enumitem}
\usepackage[hidelinks]{hyperref}
\usepackage[english]{babel}
\usepackage[utf8]{inputenc}
\usepackage[T1]{fontenc}
\input{glyphtounicode}
\pdfgentounicode=1

\addtolength{\oddsidemargin}{-0.5in}
\addtolength{\evensidemargin}{-0.5in}
\addtolength{\textwidth}{1in}
\addtolength{\topmargin}{-.5in}
\addtolength{\textheight}{1.0in}
\raggedbottom
\raggedright
\setlength{\tabcolsep}{0in}

\titleformat{\section}{\vspace{-4pt}\scshape\raggedright\large}{}{0em}{}[\color{black}\titlerule \vspace{-5pt}]

\newcommand{\entry}[4]{
  \item
  \begin{tabular*}{0.97\textwidth}[t]{l@{\extracolsep{\fill}}r}
    \textbf{#1} & #2 \\
    \textit{\small#3} & \textit{\small #4} \\
  \end{tabular*}\vspace{-7pt}
}

\begin{document}

\begin{center}
  {\Huge \scshape Seu Nome} \\ \vspace{1pt}
  \small +55 (11) 90000-0000 $|$ \href{mailto:voce@email.com}{voce@email.com} $|$
  \href{https://linkedin.com/in/seu-perfil}{linkedin.com/in/seu-perfil} $|$
  \href{https://github.com/seu-usuario}{github.com/seu-usuario}
\end{center}

\section{Resumo}
Desenvolvedor de software com 3 anos de experiência construindo aplicações web com TypeScript, React e Node.js.

\section{Experiência}
\begin{itemize}[leftmargin=0.15in, label={}]
  \entry{Empresa Exemplo}{Jan 2023 -- Atual}{Desenvolvedor Full Stack}{São Paulo, SP}
  \begin{itemize}
    \item Desenvolvi APIs REST em Node.js e NestJS atendendo 50 mil usuários por dia.
    \item Construí interfaces em React e Next.js, reduzindo o tempo de carregamento em 40\%.
    \item Modelei bancos PostgreSQL e escrevi testes automatizados com Jest.
  \end{itemize}
\end{itemize}

\section{Formação}
\begin{itemize}[leftmargin=0.15in, label={}]
  \entry{Universidade Exemplo}{2019 -- 2023}{Bacharelado em Ciência da Computação}{São Paulo, SP}
\end{itemize}

\section{Skills}
\begin{itemize}[leftmargin=0.15in, label={}]
  \small{\item{
    \textbf{Linguagens}{: TypeScript, JavaScript, Python, SQL} \\
    \textbf{Frameworks}{: React, Next.js, Node.js, NestJS} \\
    \textbf{Ferramentas}{: Git, Docker, PostgreSQL, Jest} \\
    \textbf{Idiomas}{: Português (nativo), Inglês (avançado)}
  }}
\end{itemize}

\end{document}
`;
