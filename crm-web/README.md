# CRM Web

Aplicação React com Vite. O padrão do projeto é TypeScript em modo estrito para
todo o código da aplicação.

## Comandos

- `pnpm install`: instalar dependências.
- `pnpm dev`: iniciar o servidor de desenvolvimento.
- `pnpm lint`: executar o ESLint.
- `pnpm typecheck`: verificar os tipos TypeScript.
- `pnpm build`: verificar os tipos e gerar a build de produção.

## API e login

Os dados vêm da API .NET em [`crm-app`](../crm-app/README.md). Execute `pnpm start` para subir
a API e o Vite juntos (ou `pnpm api` e `pnpm dev` em terminais separados); requer o .NET SDK 10
e o SQL Server (LocalDB ou o container do `crm-app/docker-compose.yml`). O Vite encaminha as
chamadas `/api` para a API em `http://localhost:5217`.

- O login (`POST /api/auth/login`) devolve um token JWT, guardado na sessão (`sessionStorage`)
  e enviado como `Authorization: Bearer` em todas as chamadas (`src/services/api.ts`).
- Token expirado ou inválido (HTTP 401) encerra a sessão e volta para `/login`.
- A senha nunca é armazenada: a API guarda só o hash (PBKDF2) e compara o hash no login.

Credenciais de demonstração: `corretor@jpaivaimob.com.br` / `demo1234` (João Paiva).

O `db.json` deixou de ser servido pelo json-server: agora ele é a carga inicial (seed) do banco da API.

## Rotas

- `/login`: tela de login.
- `/pipeline`: kanban de leads (exige login). Mover e excluir leads persiste
  as alterações no `db.json` via json-server.
- `/dashboard`: abas do dashboard (exige login); redireciona para `/dashboard/visao-geral`.
  - `/dashboard/visao-geral`: KPIs, funil de conversão e origem dos leads, a partir
    da coleção `dashboardDaily` do `db.json`.
  - `/dashboard/meu-funil`: funil de 6 camadas com filtro por corretor, a partir de
    `dashboardDaily` (equipe) e `brokerDaily` (por corretor).
  - `/dashboard/performance-do-dia`: fila de trabalho do dia (tarefas, visitas e leads
    novos), KPIs e escala de plantão, a partir de `dailyQueue`, `interactions`, `sales`
    e `dutySchedule`. "Minha Performance" mostra a fila do gestor (itens sem corretor).
  - `/dashboard/painel-do-gerente`: VGV (ticket médio fixo de R$ 600.000), ranking por
    corretor, funil comparativo A/B, qualidade dos leads, velocidade do funil e alertas.
    Usa `dashboardDaily`/`brokerDaily` e a base histórica `leadHistory` (900 leads com
    os marcos de contato, agendamento, visita, negociação e venda).
  - O período é compartilhado entre as abas; "Exportar Mês" baixa um CSV.
- `/importar`: envio de planilha (.xlsx/.csv, até 10 MB), texto do WhatsApp e
  sincronização do Meta Ads. A leitura, a normalização e a anti-duplicidade ficam no
  backend; na API mock cada envio só registra uma solicitação em `leadImports`
  (exibida em "Importações Recentes").
- `/leads/novo`: cadastro completo de lead (botão "Criar Lead" do menu). Valida nome,
  telefone e origem, avisa em tempo real se o telefone já existe em `leads` e, ao salvar,
  incrementa o `total` da etapa e o `leadCount` da origem.
- `/configuracoes`: configurações do sistema (abre em `geral`). "Atualizar Dados"
  recarrega a aba ativa.
  - `/configuracoes/geral`: perfil do gerente (`users`), troca de senha, contas
    (`accounts`: aprovar/reprovar/redefinir senha), convites (`inviteCodes`), Roleta do Dia
    (`rouletteDays`, uma por data; "Distribuir" faz round-robin dos leads em Encaminhar sem
    corretor de Meta ADS/Lead MVP/Site) e integração Meta Ads (`metaAdsSettings`, objeto
    único). Conexões WhatsApp/Facebook e App Secret dependem do backend.
  - `/configuracoes/origens`: unifica as variantes legadas (`originVariants`) e permite
    redirecionar origens oficiais; os leads movidos recebem `Origem anterior: X` em `notes`
    e o `leadCount` das origens é ajustado.
- `/equipe`: gestão de equipe (`accounts`). Aprova/reprova pendentes, suspende/reativa
  (status `suspenso`) e exclui membros; indicadores por corretor vêm de `brokerStats`.
  "Adicionar Membro Manual" cria uma conta já ativa (senha inicial padrão `Skip@Pass`).
  A aba de convites (`/equipe?aba=convites`) lista, copia e revoga `inviteCodes`;
  "Gerar Código de Convite" cria um `FORJA-XXXXX` com até 10 usos.
- `/relatorios`: relatórios gerenciais (abre em `gerenciais`). Calculados no front a partir
  de `leadHistory` (com `region` e `redistributed`), `dailyQueue`, `stages`, `brokers` e
  `origins`. "Baixar CSV / Excel" exporta a visão ativa; os botões de PDF usam a impressão
  do navegador. Parado = lead ativo sem contato há mais de 5 dias.
  - `/relatorios/gerenciais`: KPIs, gargalo, as 15 etapas (média, avanço, parados),
    insights de perda, performance da equipe e leads mais velhos parados.
  - `/relatorios/classicos`: filtros de período/corretor/origem, funil de 14 etapas,
    ranking por corretor (com "PDF do Corretor"), volume diário, distribuição por
    origem/região e gestão de parados, follow-ups vencidos e redistribuídos.

## Estrutura e estilos

- Estilos com **Tailwind CSS v4**; os tokens do design (cores, fontes, tamanhos)
  ficam no `@theme` de `src/index.css`. Não crie arquivos CSS por tela.
- Cada tela fica em uma pasta própria: `src/pages/<tela>/index.tsx`.
- Componentes reutilizáveis em `src/components`, chamadas à API em
  `src/services` e tipos em `src/types`.
