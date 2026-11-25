/**
 * Fixture with the structure of a real administrative résumé (tabularx skills grid,
 * \section*, custom commands, itemize). Personal data replaced with fake values.
 */
export const ADMIN_RESUME = String.raw`\documentclass[10pt,a4paper]{article}
\usepackage[top=1.4cm,bottom=1.4cm,left=1.6cm,right=1.6cm]{geometry}
\usepackage[T1]{fontenc}
\usepackage[utf8]{inputenc}
\usepackage[brazil]{babel}
\usepackage{lmodern}
\usepackage{enumitem}
\usepackage{xcolor}
\usepackage{titlesec}
\usepackage{hyperref}
\usepackage{tabularx}
\usepackage{array}
\pagestyle{empty}
\definecolor{primary}{RGB}{35, 55, 75}
\setlength{\parindent}{0pt}
\titleformat{\section}
    {\large\bfseries\color{primary}}
    {}
    {0em}
    {}
    [\vspace{-0.5em}\rule{\textwidth}{0.5pt}]

\newcommand{\experiencia}[4]{
    \textbf{#1} \hfill \textbf{#2}\\
    \textit{#3}\\
    #4
    \vspace{4pt}
}

\begin{document}

\begin{center}
    {\LARGE \textbf{Maria Exemplo da Silva}}\\[4pt]
    {\large Assistente Administrativo \textbar{} Recepção}\\[6pt]
    Recife -- Pernambuco
    \quad | \quad
    (81) 90000-0000
    \quad | \quad
    \href{mailto:maria@exemplo.com}
    {maria@exemplo.com}
\end{center}

\section*{Resumo Profissional}

Profissional com experiência em atendimento hospitalar e rotinas administrativas, agendamento de consultas e exames,
utilizando ferramentas do Pacote Office e atendimento ao cliente.

\section*{Experiência Profissional}

\experiencia
{Hospital Exemplo}
{12/2018 -- Presente}
{Cargo: Recepcionista Hospitalar}
{
\begin{itemize}
    \item Atendimento e orientação a pacientes e acompanhantes.
    \item Acompanhamento de senhas, autorizações e informações dos pacientes.
\end{itemize}
}

\section*{Competências}

\begin{tabularx}{\textwidth}{@{}X X@{}}

\textbullet\ Atendimento ao público e pacientes &
\textbullet\ Rotinas administrativas \\

\textbullet\ Comunicação e orientação ao cliente &
\textbullet\ Organização e controle de informações \\

\textbullet\ Agendamento de consultas e exames &
\textbullet\ Suporte operacional \\

\end{tabularx}

\section*{Informações Adicionais}

\begin{itemize}
    \item Conhecimento em ferramentas do Pacote Office.
    \item Disponibilidade para início imediato.
\end{itemize}

\end{document}
`;
