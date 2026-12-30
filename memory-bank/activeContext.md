# Active Context

## Foco atual (2026-12-06)

Implementar as telas da gerência que estão no menu como "Em breve", uma por vez, sempre com API, migration e
seed (roteiro em `howto-new-module.md`). Já foram feitas a **Agenda**, a **Geração de Demanda**, os **Lançamentos**,
as **Propostas Comerciais** (com o montador) e o **Armazenamento** (2026-12-08): o menu da gerência está completo.

## Decisões recentes

- **Equipes e Gerente Regional (2026-12-08)**: cada gerente tem a própria equipe (corretores com
  `accounts.managerId`), planilha (`teamSheets`, lida pela **service account única do sistema**: o gerente só
  compartilha a planilha) e Roleta do Dia (uma por data e equipe). Cargo novo `gerente-regional`: mesmas telas do
  gerente, com os dados de todas as equipes, e só acompanha (não tem equipe). Gerente vê só a equipe dele; corretor,
  só os próprios dados. O acesso vem da conta da Equipe ligada ao login (`ICurrentAccess`). Logins de teste no seed
  (`*@mvpcrm.dev`, `demo1234`). Migration `TeamsAndRegionalManager`.
- **Permissões de cadastro (2026-12-08)**: gerente cadastra corretores; gerente regional, gerentes e corretores;
  diretor e superadmin, todos; corretor, ninguém. Logins de teste aparecem na tela de login só em `pnpm dev`. Os
  "times" (subgrupos de corretores) foram criados e **descartados** pelo usuário: o agrupamento é só gerente → corretores,
  e o cartão do corretor mostra o gerente responsável.
- **Visão do corretor (2026-12-08, em andamento, tela a tela)**: o usuário passa os modelos de
  `crm-web/pages_models/corretores` um por um; cada tela reaproveita a página da gerência com `isBrokerUser()`.
  Feito: **Meu Pipeline** (colunas em `components/pipeline/broker-stages.ts`, aba "Encaminhados por mim" via
  `Lead.ForwardedByBrokerId`, migration `LeadForwardedBy`). **Alerta de lead novo** (`components/lead/new-lead-watcher.tsx`, visual do modelo
  `alerta_de_retorno_ouro_esmeralda...`): no layout, só para corretor, checa `/leads?stageId=encaminhar` a cada 60 s e
  avisa leads recebidos nas últimas 12 h ainda não vistos (localStorage `mvp-crm:seen-leads:{brokerId}`).
  **Agenda** do corretor: só os compromissos dele (API filtra), sem filtro/nome de corretor. Menu do corretor sem
  Lançamentos, Equipe e Importar (`managementOnly` no `app-layout`). Usuário disse "a agenda é única por usuário":
  falta confirmar se gerente/regional/diretor também passam a ver só a própria agenda.
  **Relatórios** do corretor: a tela "Clássicos" com corretor fixo "(Você)", sem abas gerenciais; `/relatorios` e
  `/relatorios/gerenciais` levam o corretor para `/relatorios/classicos`; desde 2026-12-10 a leitura é aberta a todos (ver "Dashboard e Relatórios abertos").
  **Geração de Demanda**: meta da equipe só leitura (cadeado), realizado/taxas dele. **Armazenamento**: só os leads
  dele, sem coluna/filtro de corretor e sem "Sincronizar Planilha Meta". **Configurações**: `pages/configuracoes/
  corretor.tsx` (perfil com e-mail só leitura, senha, alerta com "Testar Som", segurança); o alerta de lead novo toca
  som (`utils/alert-sound.ts`). Faltam: Dashboard, Propostas (lista e montador), Criar Lead, Novo Agendamento. Regras de visão nas demais telas: o usuário decide depois.
  **Meu Pipeline, ajustes (2026-12-09)**: filtros iguais aos da gerência (sem o seletor de corretor); cartão com os
  mesmos botões da gerência (Encaminhar só para a equipe, Agendar, Excluir só os próprios leads); sem o contador
  "leads encontrados". "Sincronizar Meta" (modal só leitura: pede a sincronização, sem configurar/testar/roleta) e
  "Texto Inteligente" (`/importar` só com a aba Texto) liberados ao corretor. `LeadImport.BrokerId` (migration
  `LeadImportBroker`) guarda o corretor que pediu: quando o processamento de texto existir, os leads ficam com ele.
  **Dashboard do corretor (2026-12-09)**: Visão Geral com o mesmo filtro de período da gerência (o de mês/ano foi
  removido) e sem o selo "Previsão de Receita". Performance do Dia: o corretor vê a equipe toda (decisão do usuário),
  com o seletor "Visualizar" (abre em Toda a Equipe; "Minha Performance" = ele; lista só a equipe); itens de outro
  corretor aparecem sem ações e com o nome dele.
  **Sem seletor de equipe no menu (2026-12-09)**: o usuário não queria o seletor "Equipe" do menu lateral (foi
  removido); quem vê todas as equipes vê sempre tudo. Decidido com ele: a Roleta do Dia dessas contas é a **Roleta
  Geral** (corretores de qualquer equipe, fallback das equipes sem roleta ativa; o lead vai para a equipe do corretor);
  planilha do Meta e cadastro de corretor ganharam um campo "Equipe" (`components/team/team-select.tsx`).
  **Conta agregadora (2026-12-09, decisão do usuário)**: gerente regional, diretor e superadmin são agregadores e têm
  todos os leads importados de todas as equipes. Sincronizar o Meta sem equipe lê as planilhas de **todas** as equipes
  (cada lead entra na equipe dona da planilha; o pedido em `leadImports` fica com `managerId` nulo e é concluído com o
  total). Importar Leads e o modal "Sincronizar Meta" não têm seletor de equipe (pedido do usuário): o modal da conta
  agregadora só mostra "Sincronizar todas as equipes"; configurar a planilha é com o gerente de cada equipe.
  **Importação real de planilha e texto (2026-12-09)**: `POST /api/leadImports/spreadsheet` (multipart, campo `file`,
  até 10 MB) lê o .xlsx sem pacote externo (`SpreadsheetFileReader`, OpenXML via zip) ou o .csv e cria os leads na hora;
  a importação já volta `concluido` com o resumo. Todas as abas, com cabeçalho (Meta e apelidos em português) ou sem
  (pelo conteúdo: `p:+55...`, `r$...`, moradia/investimento, nome antes do telefone, empreendimento → Region, sufixo
  "— Cópia" removido). Abas de vagas de emprego são ignoradas (anotado em `Content`). Leads: Encaminhar, Meta ADS,
  quente, NC1; gerente → equipe dele; agregador → sem equipe (Roleta Geral). Texto colado (`source: "texto"` no
  POST /leadImports) também é processado na hora: origem Lead MVP; se for corretor, os leads ficam com ele.
  Anti-duplicidade e contadores compartilhados com a sincronização do Meta (`ImportedLeads.cs`: `LeadImportSession`,
  `KnownContacts`; o agregador sem equipe checa duplicidade em todas as equipes). Testado com BALA MVP.xlsx: 3.851
  leads, reenvio = 0 novos.
  **Roleta só para corretor livre (2026-12-09, decisão do usuário)**: corretor com lead em "Lead Recebido" (Encaminhar,
  com ele, sem iniciar o atendimento) é pulado pela roleta até iniciar/mover esse lead; se todos estão ocupados, o
  lead espera na fila. API: `RouletteDay.TakeNextAvailable` + `LeadDistributionRules.BusyBrokersAsync`.
  **Oferta de lead (2026-12-09, decisão do usuário: "só associe quando ele realmente iniciar atendimento")**: a roleta
  (automática e tarefas) só **oferece** (`Lead.OfferedToBrokerId/OfferedAt`, migration `LeadOffers`); o lead fica em
  Encaminhar sem corretor (card da gerência: "Oferecido a Fulano, até HH:MM"). O corretor vê só no alerta
  (`GET /api/leads/offers`, que também traz os encaminhados à mão em Lead Recebido, prazo 12 h). "Iniciar atendimento"
  (`POST /leads/{id}/accept`, idempotente; ligar/WhatsApp no alerta também aceitam) → BrokerId, equipe do corretor,
  Tentativa de Contato. "Passar para o próximo" (`/decline`) ou 15 min sem iniciar (`ExpireLeadOffersCommand` no ciclo
  do worker) → volta à fila com `ReturnedFromBrokerId` e `ReturnedToPoolAt`=agora. Ocupado = oferta aberta ou lead
  recebido à mão sem atendimento.
  **Distribuir/Redistribuir em segundo plano (2026-12-09)**: `POST /api/rouletteDays/{id}/jobs?kind=distribuir|redistribuir`
  (202) enfileira em `RouletteJobQueue`; `RouletteJobWorker` (CrmApp.Workers) roda `RunRouletteJobCommand`; a tela
  acompanha `GET /api/rouletteDays/jobs/{jobId}` (`runRouletteJob`) e dispara `LEADS_CHANGED_EVENT` ao concluir.
  Redistribuir = depois de incluir corretor na roleta já iniciada; só mexe em leads de Encaminhar sem corretor e sem
  oferta. Botões no modal Roleta do Dia e em Configurações › Geral.
  **Dashboard/Relatórios com dados reais (2026-12-09)**: tabela `LeadEvents` (entrada, etapa, recebido) gravada
  automaticamente no `UnitOfWork.SaveChangesAsync` (ChangeTracker de Lead) e preenchida na inicialização para leads
  sem evento (`BackfillLeadEventsAsync`). `/dashboardDaily`, `/brokerDaily`, `/brokerStats` e `/leadHistory` são
  calculados de Leads + LeadEvents (+ Appointments), no dia de Brasília e com `VisibleTo(access)`; `/stages` e
  `/origins` devolvem o total real de leads visíveis. As tabelas DashboardDaily/BrokerDaily/LeadHistory/BrokerStats do
  seed não são mais lidas. Sem valor de venda no histórico (Sale não tem LeadId). Oferta da roleta grava evento `oferecido` e conta como lead recebido pelo corretor (`/brokerDaily` conta leads distintos entre recebido/oferecido; `/leadHistory` atribui o lead sem corretor a quem foi oferecido), embora o lead só passe a ser dele ao iniciar.
  **Contadores na API (2026-12-09)**: criar/mover/excluir lead atualiza `Stage.Total` e `Origin.LeadCount` no backend
  (`LeadCounters`); o front não faz mais PATCH de totais (o total da tela é o filtrado da paginação).
  **Pipeline paginado (2026-12-09)**: `GET /api/leads/board` devolve por coluna o total filtrado e 10 leads (com
  `stageId`+`skip`, a próxima página); filtros do quadro e o escopo do corretor (`scope=mine|forwarded`) vão para a
  API (`toBoardQuery`). Cada coluna rola sozinha com rolagem infinita (IntersectionObserver + "Carregar mais"). A
  roleta carrega a fila inteira de Encaminhar ao abrir (`fetchPoolStageLeads`).
  **Alerta de lead novo do corretor (2026-12-09)**: um por vez com 45 s de intervalo; "Ocultar" (botão, Esc ou
  fundo) recolhe num aviso no canto que não bloqueia a navegação. Redesenho com a skill frontend-design: o destaque
  é a barra do prazo de 12 h ("Responda até HH:MM"), ações em ordem: Ligar/WhatsApp, Iniciar atendimento, links.
  **Mover lead com observação (2026-12-09)**: no pipeline, arrastar ou "Mover" abre `components/pipeline/
  move-lead-dialog.tsx` com observação opcional, gravada no fim das `notes` (`Movido de X para Y em dd/mm/aaaa: ...`,
  `appendMoveNote`). Exceção pedida pelo usuário ("tirando o encaminhar dos gerentes"): na visão do gerente, entrar ou
  sair da coluna Encaminhar continua direto, sem modal.
  **Bloqueio do Encaminhar (2026-12-09)**: lead sem corretor não sai da coluna Encaminhar (pipeline avisa; opções do
  "Mover" desabilitadas; API `UpdateLead` responde 400).

- **Turnos de escala na Agenda (2026-12-10)**: botão "Novo Turno de Escala" (gerência) abre o modal do modelo
  `Desktop/escala.PNG` (`components/agenda/schedule-shift-dialog.tsx`). Tabela nova `ScheduleShifts` (migration
  `ScheduleShifts`, rota `/scheduleShifts`): corretor, tipo (`plantao-stand|plantao-online|acao-externa`), descrição,
  dia, início e fim. Os turnos aparecem numa faixa "Escala" no topo da grade semanal (fio colorido pelo tipo); clicar
  abre os detalhes com "Remover turno". Não substitui a `dutySchedule` antiga (o "plantão hoje" da Performance do Dia
  ainda lê ela). Os tipos de escala foram escolhidos por mim (o modelo só mostrava "Ação Externa"): confirmar.

- **Filtros Equipe/Corretor e prazo de 6 dias (2026-12-10)**: `components/dashboard/team-broker-filter.tsx` +
  `utils/team-filter.ts` nas 4 abas do Dashboard (estado no layout, compartilhado entre as abas como o período) e nos
  2 relatórios (estado por página). A API filtra `/dashboardDaily?managerId=&brokerId=`; o resto é filtrado no front
  (`/leadHistory` passou a devolver `managerId`; corretores, fila e diário por corretor pelo `broker.managerId`). Em
  Performance do Dia o corretor do filtro vira o escopo; "Minha Performance"/"Toda a Equipe" limpam o corretor.
  Prazo do Lead Recebido: 12 h → 6 dias corridos para **agendar**; mudar de etapa não segura mais o lead; o devolvido
  volta para Encaminhar. Decisão minha, a confirmar: a regra vale só nas etapas antes da visita (Encaminhar → Agendar)
  e agendamento cancelado não conta.

- **Projeto todo em Docker (2026-12-10)**: `docker-compose.yml` na raiz (SQL Server + API + front em nginx). Pedido do
  usuário: banco **sem seed de exemplo**. Como um banco limpo quebra (sem etapas, sem `MetaAdsSettings`/`CaixaSettings`
  `default`, sem nenhum login), a API ganhou a carga base (`Seed:Base`) e os logins de teste (`Seed:DevUsers`), ligados
  no compose. Os dados continuam vindo do `db.json`.

- **Publicação para teste (2026-12-10, decisão do usuário)**: comparado com Azure Container Apps + Azure SQL grátis,
  o usuário escolheu **uma VM** (Hetzner, ~R$ 30–50/mês) com tudo nela e o **proxy gratuito da Cloudflare** na frente,
  com domínio próprio (vai comprar). Motivo: o `LeadAutomationWorker` roda a cada 1 min (roleta, ofertas, 6 dias);
  com escala a zero ele pararia, e sempre ligado esgotaria a cota do SQL serverless. Vercel descartada (Hobby proíbe uso
  comercial). Arquivos em `deploy/` (ver `techContext.md`). Falta: domínio, VM e a primeira subida.
  **2026-12-11**: o usuário passou a considerar a **Hostinger VPS** (KVM 1/2, datacenter em São Paulo). Para o deploy
  não depender do firewall do painel de nenhum provedor, a restrição do 443 aos IPs da Cloudflare foi para dentro da
  VM (`deploy/cloudflare-firewall.sh`, chain `MVP-CF` no `DOCKER-USER` e no `INPUT`; testado em Docker-in-Docker:
  bloqueia quem não é Cloudflare, libera as faixas da lista e não afeta a saída HTTPS dos containers).

- **Publicado (2026-12-11)**: VPS Hostinger (Ubuntu 24.04, IP 189.12.124.86, acesso `ssh mvp-crm`), domínio
  **mvpteam.com.br** na raiz (Cloudflare, Full strict, Origin Certificate). `www` fica para depois (redirecionamento na
  Cloudflare). Deploy por tag/Run workflow configurado (secrets `DEPLOY_*`). A conta de teste `regional@mvpcrm.dev` virou
  o Gerente Regional real João Paiva (e-mail trocado no banco, em `Users` e `Accounts`). Chave da service account do
  Google instalada em `deploy/secrets/`.
- **Planilha do Meta, ajustes do primeiro uso real (2026-12-11, pedidos do usuário)**: (1) o nome da aba não pode
  quebrar a importação: o sync lê **todas as abas** e importa as que têm nome + telefone/e-mail na primeira linha; o
  painel "Abas Extras" virou "Abas Ignoradas" (aba inativa = não lida); `mainTab` ficou só no contrato. (2) Sincronizar
  mostra o andamento (etapas, consulta `GET /leadImports/{id}` a cada 1,5 s por até 90 s) e um **console** com o
  `LeadImport.Log` gravado pelo servidor (abas puladas, colunas não encontradas, linhas com erro, totais). (3) O
  Armazenamento mostra acima da tabela o **nome da planilha** de cada equipe (`TeamSheets.SheetTitle`, gravado a cada
  sync; rota `GET /metaAdsSettings/sheets`). (4) **Planilha só por compartilhamento**: a cada ciclo o worker lista no
  Google Drive as planilhas da service account (`DiscoverSharedSheetsCommand`); a do gerente ativo (e-mail de quem
  compartilhou = login) cuja equipe não tem planilha liga sozinha; as demais ficam em `ReceivedSheets` pendentes para
  usar/descartar no cartão "Planilhas Recebidas" das Configurações (nunca troca a planilha de uma equipe sozinho).
  Exige a Google Drive API ativada no projeto (sem ela: aviso no cartão). Sem custo (cota gratuita). Migration
  `MetaAdsSyncLogAndReceivedSheets` (publicada na v1.0.1, deploy por GitHub Actions funcionando).
- **Várias planilhas por equipe (2026-12-11, pedido do usuário)**: adicionar uma planilha recebida nunca troca nem
  remove as da equipe; ela passa a ler mais uma (`LeadSheets`, Id = ID no Google; `TeamSheets` ficou com as abas
  ignoradas, a soma da última leitura e o link colado). O gerente que compartilha tem a planilha adicionada sozinha.
  Cada lead importado guarda `SourceSheetId`. O Armazenamento mostra **um bloco por planilha** (nome da planilha,
  tabela com os leads dela e páginas próprias; no fim, "Outros leads"), e o botão **"Excluir leads"** de cada bloco
  apaga só os leads dela (confirmação na tela). **Desde 2026-12-29 a planilha continua sendo lida** (pedido do usuário:
  ela recebe leads novos de tempos em tempos); os apagados ficam em `DeletedSheetLeads` (migration `DeletedSheetLeads`),
  senão voltariam no ciclo seguinte. O cartão "Planilhas Recebidas" saiu das Configurações e foi para o Armazenamento.
  Migration `MultipleLeadSheetsPerTeam` copia a planilha atual de cada equipe e marca os leads já importados (testada
  numa cópia do banco local).

- **Segurança antes de publicar (2026-12-10, itens 1–5 aprovados pelo usuário)**: limite de login por IP e bloqueio
  por e-mail (429), troca de senha obrigatória (gerência cadastra com senha conhecida; logins de teste em produção),
  carimbo de segurança no token (trocar a senha encerra as outras sessões; `PUT /users/{id}/password` passou a devolver
  um login novo), `Microsoft.Bcl.Cryptography` 10.0.16 (CVE-2026-128145) e cabeçalhos de segurança/CSP no Caddy.
  Migration `UserSecurityStamp`. Pendentes (sugeridos, não aprovados): senha mais forte (mín. 10, ≠ e-mail), limite de
  descompactação do .xlsx (zip bomb), log de falhas de login e o captcha **Cloudflare Turnstile** (grátis; o usuário
  perguntou o custo).

- **Automação de leads (2026-12-08)**: novo projeto `CrmApp.Workers` (pedido do usuário: hosted service separado em
  class library) com `LeadAutomationWorker`: sincroniza a planilha do Meta Ads, devolve à fila os leads sem ação em
  12 h e distribui pela Roleta do Dia. Intervalo escolhido de 1 min (`syncIntervalMinutes` = 1 no seed). Regras
  decididas: distribuir só os leads de hoje, com duplicado por id do Meta, telefone ou e-mail. Migration
  `LeadAutomation` (Lead: `ExternalId`, `AssignedAt`, `ReturnedToPoolAt`, `ReturnedFromBrokerId`;
  `LastSyncMessage`). Testado ponta a ponta com um Google falso local.

- **2026-12-06 — `pnpm start` sobe só o Vite.** A API roda à parte (`pnpm api` ou `dotnet run`), para não
  acoplar o front ao SDK .NET.
- **2026-12-06 — Connection string do Docker nos appsettings.** Saiu do perfil `docker` do `launchSettings.json`
  (perfil removido) e foi para `appsettings.json` e `appsettings.Development.json`. Em produção deve vir de
  variável de ambiente.
- **2026-12-06 — Menu lateral espelha o modelo do dashboard da gerência**, com itens "Em breve" para telas
  ainda não feitas.
- **2026-12-06 — Agenda:**
  - Tabelas `Stands` e `Appointments`; o lead é obrigatório e o nome/telefone vêm por join (não duplicados).
  - Corretor padrão = corretor do lead; choque de horário do mesmo corretor → 409; janela 07h–22h → 400.
  - Cor do cartão por **tipo** do compromisso; status mostrado por ícone/selo.
  - Alertas sonoros são só armazenados (`AlertMinutes` como coluna JSON); o disparo fica para depois.
  - O seed ganhou carga por módulo (`SeedAgenda`), para um banco existente receber os exemplos sem ser
    recriado. Esse é o padrão para os próximos módulos.
- **2026-12-06 — Memory bank criado** em `memory-bank/` na raiz.
- **2026-12-07 — Modal Novo Agendamento** alinhado classe a classe ao modelo `corretores/novo_agendamento`;
  o campo extra "Corretor Responsável" foi mantido para a gerência.
- **2026-12-07 — Retornos Pendentes:** o ícone de calendário do perfil abre um popover
  (`components/agenda/pending-returns-popover.tsx`). A fonte são os agendamentos `kind=retorno` em aberto (e não
  a `dailyQueue`, que não tem horário nem telefone em todas as tarefas). A API ganhou os filtros `kind` e
  `pending` em `GET /appointments`. Os exemplos `ag18`–`ag24` foram adicionados ao `db.json` e inseridos
  direto no banco de dev existente (o seed da agenda só roda com `Stands` vazio).
- **2026-12-07 — Geração de Demanda:** tabela `Goals` (`Month`, `Scope`, `UserId`, metas) com índice único
  (Month, Scope, UserId) sem filtro, para o NULL da meta da equipe também valer. Rotas `/goals` (PUT por mês,
  upsert) e `/demandMetrics` (calculado do `leadHistory`). Seed `SeedGoals` roda com `Goals` vazia. Tokens
  `--color-dark-*` adicionados ao `index.css` (só os usados pelo bloco escuro "Meta da Equipe").
- **2026-12-07 — axios:** o front passou a usar axios em todas as requests (`services/api.ts`: instância `http`
  com interceptors de token, 401 e `ApiError`). Os helpers `apiGet/...` foram mantidos sobre o axios, então os
  services não mudaram de assinatura; query strings viraram `params`. O login também usa o cliente.

- **2026-12-07 — Alias `@/`** para `src/` em todos os imports do front (ver `frontendPatterns.md`).
- **2026-12-07 — Lançamentos:**
  - Tabelas `Launches` e `LaunchUnits` (FK com cascata); rotas `/launches` e `/launchUnits`. O resumo do espelho
    (`units`: total, disponíveis, reservadas, vendidas) é calculado por consulta agrupada, não fica gravado.
  - Nome do lançamento único (409); código da unidade único por lançamento (409).
  - O modal do modelo não tem UF, vagas nem destaque, mas o cartão mostra os três: foram acrescentados ao modal
    (UF na linha de cidade; vagas + checkbox "Destaque" numa linha própria). O mesmo modal edita (lápis).
  - O % de obra (campo do modal) aparece no selo de status do cartão em "Em Construção" e "Fase Final".
  - "Ver unidades & espelho" não tem modelo: virou um modal simples (status por unidade, incluir, excluir).
  - `DialogShell` ganhou `size="lg"` (max-w-2xl, rounded-2xl, como o modal do modelo). Token
    `--color-dark-surface` adicionado ao `index.css` (sobreposição da capa).
  - Seed `SeedLaunches` roda com `Launches` vazia: os 3 empreendimentos do modelo e 11 unidades.

- **2026-12-07 — Swagger UI em Development** (`/swagger`): só o pacote `Swashbuckle.AspNetCore.SwaggerUI`, lendo o
  `/openapi/v1.json` já gerado pelo `Microsoft.AspNetCore.OpenApi` (não trocamos o gerador; o Scalar continua).
  `UseSwaggerUI` fica dentro do `IsDevelopment()` e antes de `UseAuthentication`, senão a política de fallback
  exigiria token para abrir a página.

- **2026-12-07 — Propostas Comerciais:**
  - Tabela `Proposals`; rotas `/proposals`. Empreendimento = `LaunchId` **ou** `DevelopmentName` livre; cliente =
    `LeadId` **ou** `ClientName`/`ClientPhone` livres. Com vínculo o texto livre não é gravado: a API resolve o nome
    pelo lançamento/lead (mesma ideia da Agenda). O seed usa empreendimentos do modelo que não são lançamentos
    cadastrados, por isso o texto livre existe.
  - FKs: lead em cascata (como na Agenda); lançamento e corretor com `Restrict`. Excluir lançamento com propostas
    → 409 na API (checado antes de ir ao banco).
  - Status `rascunho|enviada|aceita|recusada` (o modelo só mostra "enviada"); o seed tem um de cada para exibir os
    selos. Corretor sem lead → obrigatório; com lead → padrão é o corretor do lead.
  - O olho abre um modal de detalhes (sem modelo) com troca de status e a ficha do lead; "Ver Ficha do Lead" abre o
    mesmo modal. "Parâmetros Caixa" segue "Em breve" (é da etapa 2 do montador).
- **2026-12-07 — Montador de propostas, etapa 1** (decidido com o usuário: o botão "Gerar Nova Proposta" abre o
  montador; o modelo `corretores/propostas_comerciais_...` é só o estado vazio da listagem):
  - Rotas `/propostas-comerciais/nova` e `/propostas-comerciais/:id/editar` (o lápis do cartão edita no montador).
  - Migration `ProposalMontadorFields` (escrita à mão para converter dados): `UnitDescription` ("unidade ·
    tipologia") virou `Unit` + `Typology`, entrou `ParkingSpaces`, e o texto `Bonus` virou o booleano `ItbiBonus`,
    aceito só com `table = caixa` (regra do modelo). O cartão monta "unidade · tipologia" e o texto fixo
    "ITBI + Registro bonificados".
  - Extras da gerência no montador: "Lead Vinculado" (preenche nome/telefone, somente leitura, e sugere o corretor
    do lead) e "Corretor Responsável". O empreendimento é texto com sugestões dos lançamentos; se o nome bater com
    um lançamento, grava `launchId`.
  - Valores como no modelo: valor de tabela + desconto → valor final (máscara de centavos, sem "R$").
  - "Salvar Proposta" (topo) = rascunho, ou mantém o status ao editar; "Salvar e Gerar Proposta" (rodapé) = enviada.
    Ao salvar, volta à listagem com a mensagem de sucesso no `state` da navegação.
- **2026-12-07 — Montador de propostas, etapa 2** (o usuário apontou que faltava o resto do modelo):
  - Migration `ProposalSimulation`: colunas JSON `Simulation` e `Scenarios` em `Proposals` (value converter
    `HasJsonConversion`), tabela `ProposalImages` (data URLs, fora da listagem) e tabela `CaixaSettings` (registro
    único, rota `api/caixaSettings`, seed `caixaSettings` no `db.json`).
  - A API guarda só as **entradas** da simulação; o front recalcula tudo (`utils/proposal-simulation.ts`). Os números
    do modelo conferem (464k/522k, teto 440k, entrada 130k, saldo 99k, Price 3.638,08, SAC 4.556,24, Especial
    456k/114k/48x 2.062,50), **exceto** a parcela corrigida das 84x: o modelo mostra 1.903,04, que nenhuma fórmula
    padrão reproduz; usamos a parcela fixa equivalente (valor presente com 0,5% a.m. na obra e 1,5% depois) =
    1.790,13. Confirmar com o usuário se a construtora usa outra regra.
  - Decisões sem modelo: Direta/Especial usam "% pago nas chaves" (padrão 80%, do cenário 3 do modelo); o toggle
    Price/SAC da pós-chave é o mesmo estado da regra 80%/90%; MCMV sem enquadramento simula pelo SBPE e avisa; a
    prévia em PDF usa a impressão do navegador e omite renda/avaliação e a faixa do MCMV.
  - Valores iniciais dos Parâmetros Caixa são suposições a conferir pelo gerente (faixas 1 a 3 do MCMV de 2025;
    faixa 4 ajustada ao modelo: renda até R$ 15 mil, teto R$ 600 mil, financiamento até R$ 440 mil, 10% a.a.).
  - O nome do corretor aparece sem o sufixo "(CRECI ...)" (`brokerDisplayName`), como no modelo.

- **2026-12-07 — Pipeline (ajustes pedidos pelo usuário, um a um):**
  - Cartão: nome completo do corretor numa linha própria; "Encaminhar" e "Agendar lead" lado a lado. "Agendar lead"
    abre o modal da Agenda (`AppointmentDialog` ganhou `initialLeadId`).
  - Encaminhar (individual e em massa) abre `components/pipeline/forward-leads-dialog.tsx`: corretor destinatário +
    "Observação / Contexto da Tratativa (opcional)". A observação vai para o fim das `notes` do lead
    (`Encaminhado para X em dd/mm/aaaa: ...`, `appendForwardNote`), como o "Origem anterior" da unificação de origens.
    O encaminhamento não muda a etapa.
  - Excluir abre `delete-lead-dialog.tsx` (em vez de `window.confirm`). Novo Lead → `/leads/novo`; Texto Inteligente
    → `/importar?aba=texto`.
  - Modais renderizados dentro de uma coluna do kanban usam portal: o `backdrop-blur` da coluna prende o `fixed`.
- **2026-12-07 — Roleta do Dia (modal do Pipeline):** `components/pipeline/roulette-dialog.tsx`, fiel ao modelo.
  Campo novo `RouletteDay.IsActive` (migration `RouletteDayIsActive`, padrão `true` só na migration: um
  `HasDefaultValue(true)` em `bool` faria o EF gravar `true` quando o valor fosse `false`). A data é escolhível;
  distribuir só com a data de hoje, sem alterações pendentes. `distributePoolLeads` agora devolve também as
  atribuições, para o Pipeline atualizar os cartões.

- **2026-12-08 — Armazenamento (visão planilha):** só front, sem API nova: todos os campos do modelo já existem no
  lead. Mapeamentos: "Entrada" = data de entrada (`createdAt`), não o valor de entrada; "Lead Recebido" do modelo =
  etapa Encaminhar; orçamento vazio = "A Combinar". Extras da gerência: filtro e coluna "Corretor" (com "Sem
  corretor"). Região é texto livre, por isso o filtro lista as regiões existentes (comparação sem caixa/acento) em
  vez da lista fixa do modelo. Paginação de 25 no cliente; a ficha "Lead Completo" (sem modelo) é um modal somente
  leitura (`components/storage/lead-details-dialog.tsx`). "PocketBase" do modelo virou "Base Compartilhada da Equipe".
  A barra de rolagem do `.table-scroll` foi feita com variantes arbitrárias do Tailwind (sem CSS por tela).
- **2026-12-08 — Leads de exemplo completos:** `leads` do `db.json` passou de 15 para 60 (ids 16–60, com e-mail,
  região, orçamento, entrada, finalidade, prazo, pagamento e observações; ~15% ficam parciais de propósito). Foram
  inseridos também direto no banco de dev (`INSERT ... IF NOT EXISTS`), já que o `SeedCore` só roda com o banco vazio.
  Os contadores `stages.total` e `origins.leadCount` **não** foram mexidos: são totais agregados da operação, não a
  contagem da coleção `leads`.
- **2026-12-08 — Contador de retornos pendentes** no ícone de calendário do menu (bolinha `bg-light-error`, canto
  superior direito, oculta com zero, "99+" acima de 99). O `AppLayout` busca `/appointments?kind=retorno&pending=true`
  ao trocar de rota e ao fechar o painel; com o painel aberto, o `PendingReturnsPopover` informa o restante por
  `onRemainingChange`. Não há atualização em tempo real (sem polling).
- **2026-12-08 — Marca "MVP CRM":** "JPAIVA IMOB" e "JPAIVA CRM" viraram "MVP CRM" em toda a interface (menu,
  login, `<title>`, textos das telas). Ao copiar modelos de `pages_models`, trocar a marca. Chaves internas
  (`jpaiva-crm:session`, `application/x-jpaiva-lead`) e o e-mail de demonstração ficaram como estavam.
- **2026-12-08 — Importação Meta Ads, fase 1 (modal "Sincronizar Planilha Google"):**
  - Plano combinado com o usuário em 4 fases: (1) configuração + Testar Conexão + modal; (2) sincronização manual
    lendo as abas e criando leads com anti-duplicidade; (3) rotina automática de 15 min + Roleta do Dia no servidor;
    (4) opcional: webhook Leadgen direto do Meta. **Fase 1 pronta.**
  - `MetaAdsSettings` ganhou `SheetId` e `ServiceAccountEmail` (migration `MetaAdsSheetConfig`, método
    `ConfigureSheet` fora do `Update` posicional). Valores do modelo no `db.json`; no banco de dev foram gravados por PATCH.
  - A chave privada da service account fica só no servidor (`GoogleSheets:CredentialsPath`/`CredentialsJson`); a tela
    mostra apenas o e-mail. `POST /metaAdsSettings/test` devolve sempre 200 com `success`/`message` (403 → compartilhar
    a planilha; 404 → ID errado; chave recusada; e-mail da chave diferente do configurado; aba inexistente). Colunas
    esperadas ausentes só geram aviso: o cabeçalho real ainda não foi confirmado.
  - **Refit** por pedido do usuário (`Refit.HttpClientFactory` 18: o registro é `AddRefitGeneratedClient<T>()`, não
    `AddRefitClient`). Sem o SDK do Google: o JWT RS256 é assinado com `Microsoft.IdentityModel.JsonWebTokens`, que já
    existia. `Microsoft.Extensions.Options.ConfigurationExtensions` subiu para 10.0.15 (conflito NU1605 com o Refit).
  - Verificado numa segunda instância da API (porta 5218): sem configuração, PATCH inválido (400), sem chave e com uma
    chave falsa (o Google recusa e a mensagem certa aparece). Falta testar com a chave real.
  - Pendências para a fase 2 (perguntadas ao usuário): cabeçalho real e linhas de exemplo das abas SBPE/MCMV, respostas
    possíveis de renda e objetivo, chave JSON real, regra de duplicidade.

## Próximos passos

1. Testar a Agenda no navegador (grade semanal, lista mensal, criar, mudar status, excluir).
2. Testar Geração de Demanda, Lançamentos, Propostas e o montador completo no navegador (inclusive a impressão em
   PDF); confirmar com o usuário a fórmula das 84x corrigidas e os valores iniciais dos Parâmetros Caixa.
   Testar o Armazenamento no navegador (filtros, paginação, ficha, CSV).
3. Separar menu/rotas por perfil antes de começar as telas do corretor. Nelas: avisar o corretor do lead recebido e
   mostrar o prazo de 12 h (`assignedAt`).
5. Testar a sincronização com a chave real da service account (`GoogleSheets__CredentialsPath`).
6. Aplicar a regra de equipe nas demais telas (dashboard, relatórios, agenda, propostas, metas, fila do dia) e
   esconder do corretor o menu da gerência.
4. Corrigir as pendências de documentação listadas em `progress.md`.

- **Dashboard e Relatórios abertos (2026-12-10)**: decisão do usuário: todo mundo vê tudo de todas as equipes, inclusive
  nome/telefone dos leads e o cliente das vendas, para gerar competitividade. A API deixou de limitar a leitura de
  `/dashboardDaily`, `/brokerDaily`, `/brokerStats`, `/leadHistory`, `/sales`, `/dailyQueue` e `/interactions`
  (`managerId`/`brokerId` só filtram) e ganhou `GET /teams`. No front, Equipe e Corretor aparecem para todos; o
  corretor começa filtrado nele mesmo. Escrita segue restrita (403 em item de outro corretor). Painel do Gerente e
  Relatórios Gerenciais seguem só da gerência.

- **Leads Recebidos (2026-12-29)**: aba do Dashboard só para quem vê todas as equipes (`GET /leadsReceived`): total geral
  e por planilha em um dia, mês, ano ou período livre. Conta por `Lead.CreatedAt`; leads excluídos não entram.
- **Pipeline do regional (2026-12-29)**: o quadro (`GET /leads/board`) do gerente regional mostra só os leads dele (sem
  equipe); ao encaminhar para um gerente ou corretor, o lead sai do quadro. Gerente: a equipe dele, como antes. Diretor e
  superadmin seguem vendo todos. A Roleta Geral distribui só os leads sem equipe, nunca os de um gerente. Armazenamento, Dashboard e Relatórios do regional não mudaram.
- **Mesma leitura de abas na sincronização e no upload (2026-12-30, pedido do usuário)**: a planilha de uma gerente tinha 5 de
  6 abas puladas (cabeçalho com outros nomes, ou sem cabeçalho). `SpreadsheetLeadRows` passou a ser a única leitura; o
  leitor por cabeçalho do Meta saiu. Decisões minhas: nome sem cabeçalho pela coluna que menos se repete ("nome, cidade,
  telefone" pegava a cidade); `numero_do_whatsapp` antes de `phone_number`; aba sem cabeçalho só entra na sincronização
  com metade das linhas válidas; "vaga de garagem" não é vaga de emprego. Testado com o .xlsx real da
  equipe da Laura (6 abas, banco em memória, sem o Google); `work_phone_number` entrou nas colunas de telefone. Publicado na
  v1.0.12. Abas antes puladas podem trazer muitos leads antigos (sem data = recebidos no dia) e a roleta os oferece: marcar
  como inativas as abas que não devem entrar.
