/**
 * Known skills with their aliases. Matching is accent/case-insensitive unless an
 * alias is prefixed with `=` (case-sensitive, used for ambiguous words like "Go").
 */
export type SkillCategory =
  | 'language'
  | 'frontend'
  | 'backend'
  | 'mobile'
  | 'database'
  | 'cloud'
  | 'devops'
  | 'data'
  | 'testing'
  | 'tool'
  | 'practice'
  | 'office'
  | 'admin'
  | 'service'
  | 'health'
  | 'finance'
  | 'hr'
  | 'sales'
  | 'logistics'
  | 'soft';

export interface SkillEntry {
  name: string;
  category: SkillCategory;
  aliases: string[];
}

const s = (name: string, category: SkillCategory, ...aliases: string[]): SkillEntry => ({
  name,
  category,
  aliases: [name.toLowerCase(), ...aliases],
});

/** Case-sensitive variant for names that are also common words. */
const cs = (name: string, category: SkillCategory, ...aliases: string[]): SkillEntry => ({
  name,
  category,
  aliases: [`=${name}`, ...aliases],
});

export const SKILLS: SkillEntry[] = [
  // Languages
  s('JavaScript', 'language', 'js', 'ecmascript', 'es6'),
  s('TypeScript', 'language', '=TS'),
  s('Python', 'language'),
  s('Java', 'language'),
  s('Kotlin', 'language'),
  { name: 'C', category: 'language', aliases: ['=C', 'linguagem c'] },
  s('C++', 'language', 'cpp'),
  s('C#', 'language', 'csharp', 'c sharp'),
  { name: 'Go', category: 'language', aliases: ['golang', '=Go', '=GO'] },
  s('Rust', 'language'),
  s('Ruby', 'language'),
  s('PHP', 'language'),
  { name: 'Swift', category: 'language', aliases: ['=Swift', 'swiftui'] },
  s('Scala', 'language'),
  s('Elixir', 'language'),
  s('Dart', 'language'),
  { name: 'R', category: 'language', aliases: ['=R', 'linguagem r', 'rstudio'] },
  s('SQL', 'language'),
  s('Bash', 'language', 'shell script', 'shell'),
  s('HTML', 'frontend', 'html5'),
  s('CSS', 'frontend', 'css3'),
  s('Lua', 'language'),
  s('Clojure', 'language'),
  s('Haskell', 'language'),
  s('COBOL', 'language'),
  s('Solidity', 'language'),

  // Front-end
  s('React', 'frontend', 'react.js', 'reactjs'),
  s('Next.js', 'frontend', 'nextjs', 'next js'),
  s('Angular', 'frontend', 'angularjs'),
  s('Vue.js', 'frontend', 'vue', 'vuejs', 'nuxt'),
  s('Svelte', 'frontend', 'sveltekit'),
  s('Redux', 'frontend'),
  s('Tailwind CSS', 'frontend', 'tailwind'),
  s('Sass', 'frontend', 'scss'),
  s('Bootstrap', 'frontend'),
  s('Webpack', 'frontend'),
  s('Vite', 'frontend'),
  s('jQuery', 'frontend'),
  s('Material UI', 'frontend', 'mui'),
  s('Styled Components', 'frontend', 'styled-components'),

  // Back-end
  s('Node.js', 'backend', 'nodejs', 'node js', 'node'),
  s('NestJS', 'backend', 'nest.js', 'nest js'),
  { name: 'Express', category: 'backend', aliases: ['express.js', 'expressjs', '=Express'] },
  s('Spring Boot', 'backend', 'springboot'),
  { name: 'Spring', category: 'backend', aliases: ['spring framework', '=Spring'] },
  s('Django', 'backend'),
  s('Flask', 'backend'),
  s('FastAPI', 'backend'),
  s('.NET', 'backend', 'dotnet', 'asp.net', '.net core'),
  s('Ruby on Rails', 'backend', 'rails'),
  s('Laravel', 'backend'),
  s('GraphQL', 'backend'),
  cs('REST', 'backend', 'restful', 'rest api', 'apis rest', 'api rest'),
  s('gRPC', 'backend'),
  s('Microsserviços', 'backend', 'microservices', 'microsservicos', 'microservicos', 'micro-services'),
  s('Kafka', 'backend', 'apache kafka'),
  s('RabbitMQ', 'backend'),
  s('WebSockets', 'backend', 'websocket'),
  s('Hibernate', 'backend', 'jpa'),
  s('Prisma', 'backend'),
  s('TypeORM', 'backend'),
  s('OAuth', 'backend', 'oauth2', 'openid connect', 'oidc'),
  s('JWT', 'backend'),

  // Mobile
  s('React Native', 'mobile'),
  s('Flutter', 'mobile'),
  s('Android', 'mobile'),
  s('iOS', 'mobile'),

  // Databases
  s('PostgreSQL', 'database', 'postgres'),
  s('MySQL', 'database'),
  s('SQL Server', 'database', 'mssql'),
  s('Oracle', 'database', 'pl/sql', 'plsql'),
  s('MongoDB', 'database', 'mongo'),
  s('Redis', 'database'),
  s('Elasticsearch', 'database', 'elastic search', 'opensearch'),
  s('DynamoDB', 'database'),
  s('Cassandra', 'database'),
  s('SQLite', 'database'),
  s('Firebase', 'database', 'firestore'),
  s('NoSQL', 'database'),

  // Cloud
  s('AWS', 'cloud', 'amazon web services'),
  s('Azure', 'cloud', 'microsoft azure'),
  s('GCP', 'cloud', 'google cloud', 'google cloud platform'),
  s('Lambda', 'cloud', 'aws lambda'),
  s('EC2', 'cloud'),
  s('S3', 'cloud'),
  s('Serverless', 'cloud'),
  s('Vercel', 'cloud'),
  s('Heroku', 'cloud'),

  // DevOps
  s('Docker', 'devops', 'containers', 'conteineres'),
  s('Kubernetes', 'devops', 'k8s'),
  s('Terraform', 'devops'),
  s('Ansible', 'devops'),
  s('CI/CD', 'devops', 'ci cd', 'continuous integration', 'integracao continua', 'entrega continua'),
  s('GitHub Actions', 'devops'),
  s('GitLab CI', 'devops'),
  s('Jenkins', 'devops'),
  s('Linux', 'devops'),
  s('Nginx', 'devops'),
  s('Prometheus', 'devops'),
  s('Grafana', 'devops'),
  s('Datadog', 'devops'),
  s('Helm', 'devops'),
  s('Observabilidade', 'devops', 'observability'),

  // Data / ML
  s('Machine Learning', 'data', 'aprendizado de maquina', '=ML'),
  s('Deep Learning', 'data'),
  s('Inteligência Artificial', 'data', 'artificial intelligence', 'inteligencia artificial', '=IA', '=AI'),
  s('LLM', 'data', 'llms', 'large language models', 'genai', 'ia generativa', 'generative ai'),
  s('NLP', 'data', 'pln', 'natural language processing'),
  s('Pandas', 'data'),
  s('NumPy', 'data'),
  s('scikit-learn', 'data', 'sklearn'),
  s('TensorFlow', 'data'),
  s('PyTorch', 'data'),
  { name: 'Spark', category: 'data', aliases: ['apache spark', 'pyspark', '=Spark'] },
  s('Hadoop', 'data'),
  s('Airflow', 'data', 'apache airflow'),
  s('dbt', 'data'),
  s('ETL', 'data', 'elt'),
  s('Data Warehouse', 'data', 'datawarehouse', '=DW'),
  s('BigQuery', 'data'),
  s('Snowflake', 'data'),
  s('Databricks', 'data'),
  s('Power BI', 'data', 'powerbi'),
  s('Tableau', 'data'),
  s('Excel', 'office', 'excel avancado', 'planilhas excel', 'microsoft excel', 'procv', 'tabela dinamica', 'tabelas dinamicas'),
  s('Estatística', 'data', 'statistics', 'estatistica'),

  // Testing
  s('Jest', 'testing'),
  s('Vitest', 'testing'),
  s('Cypress', 'testing'),
  s('Playwright', 'testing'),
  s('Selenium', 'testing'),
  s('JUnit', 'testing'),
  s('PyTest', 'testing'),
  s('TDD', 'testing', 'test driven development'),
  s('Testes unitários', 'testing', 'unit tests', 'unit testing', 'testes unitarios', 'testes automatizados', 'automated tests'),

  // Tools
  s('Git', 'tool'),
  s('GitHub', 'tool'),
  s('GitLab', 'tool'),
  s('Jira', 'tool'),
  s('Figma', 'tool'),
  s('Postman', 'tool'),
  s('Confluence', 'tool'),
  s('SAP', 'tool'),
  s('Salesforce', 'tool'),

  // Practices
  s('Scrum', 'practice'),
  s('Kanban', 'practice'),
  s('Metodologias Ágeis', 'practice', 'agile', 'agil', 'metodologias ageis', 'ageis'),
  s('Clean Code', 'practice'),
  s('Clean Architecture', 'practice', 'arquitetura limpa'),
  cs('SOLID', 'practice'),
  s('DDD', 'practice', 'domain driven design'),
  s('Design Patterns', 'practice', 'padroes de projeto'),
  s('Code Review', 'practice', 'revisao de codigo'),
  s('System Design', 'practice'),
  s('Segurança', 'practice', 'security', 'seguranca', 'owasp', 'appsec'),
  s('LGPD', 'practice', 'gdpr'),
  s('Acessibilidade', 'practice', 'accessibility', 'a11y', 'wcag'),
  s('SEO', 'practice'),
  s('UX', 'practice', 'ui/ux', 'user experience'),

  // Soft skills
  s('Comunicação', 'soft', 'communication', 'comunicacao'),
  s('Trabalho em equipe', 'soft', 'teamwork', 'team player', 'trabalho em time'),
  s('Liderança', 'soft', 'leadership', 'lideranca'),
  s('Inglês', 'soft', 'english', 'ingles'),
  s('Espanhol', 'soft', 'spanish'),
  s('Resolução de problemas', 'soft', 'problem solving', 'resolucao de problemas'),
  s('Mentoria', 'soft', 'mentoring', 'mentorship'),

  // Office / productivity
  s('Pacote Office', 'office', 'microsoft office', 'ms office', 'office 365', 'microsoft 365', 'pacote microsoft office'),
  { name: 'Word', category: 'office', aliases: ['=Word', 'microsoft word', 'ms word'] },
  s('PowerPoint', 'office', 'power point'),
  s('Outlook', 'office'),
  s('Google Workspace', 'office', 'g suite', 'gsuite', 'google sheets', 'planilhas google', 'google docs'),
  s('Planilhas', 'office', 'planilha', 'spreadsheets'),
  s('Digitação', 'office', 'digitacao', 'typing'),
  s('Informática', 'office', 'informatica', 'informatica basica', 'conhecimentos em informatica'),

  // Administrative
  s('Rotinas administrativas', 'admin', 'rotina administrativa', 'atividades administrativas', 'servicos administrativos', 'apoio administrativo', 'suporte administrativo'),
  s('Gestão de documentos', 'admin', 'gestao de documentos', 'controle de documentos', 'arquivamento', 'arquivo de documentos', 'organizacao de documentos', 'gestao documental'),
  s('Elaboração de relatórios', 'admin', 'elaboracao de relatorios', 'relatorio', 'relatorios gerenciais', 'reports'),
  s('Agendamento', 'admin', 'agendamento de consultas', 'agendamento de exames', 'marcacao de consultas', 'controle de agenda', 'gestao de agenda'),
  s('Cadastro', 'admin', 'cadastro de clientes', 'atualizacao cadastral'),
  s('Compras', 'admin', 'cotacao', 'cotacoes', 'pedidos de compra', 'suprimentos'),
  s('Secretariado', 'admin', 'secretaria executiva', 'assistente executiva'),
  s('ERP', 'admin', 'sistema erp'),
  s('TOTVS', 'admin', 'protheus', 'rm totvs', 'datasul'),
  s('Lançamento de dados', 'admin', 'lancamento de dados', 'entrada de dados', 'data entry', 'alimentacao de sistemas'),
  s('Correspondências', 'admin', 'correspondencia', 'malote'),

  // Customer service
  s('Atendimento ao cliente', 'service', 'atendimento a clientes', 'atendimento ao publico', 'atendimento ao paciente', 'atendimento a pacientes', 'customer service', 'suporte ao cliente', 'sac'),
  s('Atendimento telefônico', 'service', 'atendimento telefonico', 'telefonia', 'atendimento via telefone', 'call center', 'telemarketing'),
  s('Recepção', 'service', 'recepcao', 'recepcionista', 'recepcionar'),
  s('Pós-venda', 'sales', 'pos-venda', 'pos venda'),
  s('Resolução de conflitos', 'soft', 'resolucao de conflitos', 'gestao de conflitos'),

  // Health administration
  s('Faturamento hospitalar', 'health', 'faturamento de convenios', 'faturamento medico', 'faturamento de contas medicas'),
  s('Convênios', 'health', 'convenio', 'planos de saude', 'plano de saude', 'operadoras de saude'),
  s('Autorizações', 'health', 'autorizacao', 'autorizacao de procedimentos', 'guias tiss', 'tiss', 'tuss'),
  s('Prontuário', 'health', 'prontuario', 'prontuario eletronico'),
  s('Tasy', 'health'),
  s('SUS', 'health'),
  s('Ambiente hospitalar', 'health', 'hospitalar', 'unidade de saude'),

  // Finance / accounting
  s('Contas a pagar', 'finance'),
  s('Contas a receber', 'finance'),
  s('Faturamento', 'finance', 'emissao de boletos', 'boleto'),
  s('Notas fiscais', 'finance', 'nota fiscal', 'emissao de notas', 'nf-e', 'nfe', 'nfs-e'),
  s('Conciliação bancária', 'finance', 'conciliacao bancaria', 'conciliacao'),
  s('Fluxo de caixa', 'finance', 'controle de caixa'),
  s('Cobrança', 'finance', 'cobranca'),
  s('Contabilidade', 'finance', 'contabil', 'lancamentos contabeis'),
  s('Tesouraria', 'finance'),

  // HR
  s('Departamento pessoal', 'hr', '=DP', 'rotinas de dp', 'rotinas de departamento pessoal'),
  s('Folha de pagamento', 'hr'),
  s('Admissão e demissão', 'hr', 'admissao', 'demissao', 'rescisao'),
  s('Recrutamento e seleção', 'hr', 'recrutamento', 'selecao de candidatos', 'triagem de curriculos'),
  s('Gestão de benefícios', 'hr', 'gestao de beneficios', 'administracao de beneficios', 'vale transporte'),
  s('eSocial', 'hr', 'e-social'),
  s('Ponto eletrônico', 'hr', 'ponto eletronico', 'controle de ponto', 'controle de frequencia'),

  // Sales
  s('Vendas', 'sales', 'venda', 'vendas consultivas', 'vendedor', 'vendedora'),
  s('Negociação', 'sales', 'negociacao', 'negociar'),
  s('Prospecção', 'sales', 'prospeccao', 'prospeccao de clientes'),
  s('CRM', 'sales', 'hubspot', 'pipedrive', 'rd station'),
  s('Metas', 'sales', 'cumprimento de metas', 'batimento de metas', 'orientado a metas'),

  // Logistics
  s('Controle de estoque', 'logistics', 'gestao de estoque', 'inventario', 'estoque'),
  s('Logística', 'logistics', 'logistica'),
  s('Expedição', 'logistics', 'expedicao', 'recebimento de mercadorias'),
  s('CNH', 'logistics', 'carteira de motorista', 'habilitacao'),

  // Soft skills (non-tech)
  s('Organização', 'soft', 'organizacao', 'organizado', 'organizada'),
  s('Proatividade', 'soft', 'proativo', 'proativa'),
  s('Atenção aos detalhes', 'soft', 'atencao aos detalhes', 'atento a detalhes', 'atenta a detalhes', 'detalhista'),
  s('Gestão do tempo', 'soft', 'gestao do tempo', 'cumprimento de prazos', 'pontualidade'),
  s('Trabalho sob pressão', 'soft', 'trabalho sob pressao', 'trabalhar sob pressao'),
  s('Empatia', 'soft', 'empatico', 'empatica'),
  s('Ética', 'soft', 'etica', 'sigilo', 'confidencialidade', 'discricao'),
  s('Planejamento', 'soft', 'planejar'),
  s('Flexibilidade', 'soft', 'adaptabilidade', 'facilidade de adaptacao'),
  s('Cordialidade', 'soft', 'cordial', 'simpatia', 'boa postura'),
];
