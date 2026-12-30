# CRM App — API

API REST em **.NET 10** com **Clean Architecture**, **CQRS**, **Entity Framework Core 10** sobre
**SQL Server** e **Unit of Work**. As entidades e os dados iniciais vêm do `crm-web/db.json`, e as rotas
seguem os mesmos nomes de coleção do json-server, sob o prefixo `/api`.

## Estrutura

```
crm-app/
├─ CrmApp.slnx
└─ src/
   ├─ CrmApp.Domain/          Entidades, objetos de valor e regras (sem dependências externas)
   ├─ CrmApp.Application/     CQRS: comandos, consultas, handlers, DTOs, validação (FluentValidation)
   │  ├─ Abstractions/        ISender, ICommand/IQuery, IUnitOfWork, IRepository, IReadDbContext
   │  └─ Features/<Recurso>/  Um módulo por recurso (Leads, Stages, Accounts...)
   ├─ CrmApp.Infrastructure/  EF Core (DbContext, mapeamentos, migrations), UoW, repositórios, seed, hash de senha
   ├─ CrmApp.Workers/         Serviços em segundo plano (hosted services): automação de leads
   └─ CrmApp.Api/             Controllers, tratamento de erros (ProblemDetails), OpenAPI/Scalar/Swagger UI
└─ tests/
   ├─ CrmApp.UnitTests/         Regras do domínio e handlers (EF Core InMemory + relógio falso)
   └─ CrmApp.IntegrationTests/  API de ponta a ponta: HTTP + JWT + CQRS + EF Core, com banco em memória
```

Dependências: `Api → Application + Infrastructure + Workers`, `Workers → Application`, `Infrastructure → Application`,
`Application → Domain`. O Workers só envia comandos pelo `ISender`; as regras ficam no Application.

### CQRS e Unit of Work

- **Comandos** (`ICommand<T>`) alteram estado: o handler usa `IUnitOfWork.Repository<T>()` e grava tudo com
  `SaveChangesAsync` em uma única transação.
- **Consultas** (`IQuery<T>`) usam `IReadDbContext` (consultas `AsNoTracking`) e devolvem DTOs.
- O `ISender` (dispatcher próprio, sem MediatR) executa os validadores FluentValidation antes de cada handler.
- **PATCH parcial**: os comandos de atualização usam `Optional<T>`, que distingue campo **não enviado** de
  campo enviado como `null`. É a mesma semântica do json-server; por exemplo, `{"brokerId": null}` remove o corretor.

### Banco relacional

- Chaves em texto (`nvarchar(64)`), preservando os ids do `db.json` (`meta-ads`, `2026-11-01`...).
- Chaves estrangeiras reais entre leads, etapas, origens, corretores, tipologias, faixas de renda etc.
- Mapas e listas do JSON viram tabelas filhas: `DashboardDailyStagePassages`, `DashboardDailyOriginLeads`,
  `BrokerDailyStagePassages`, `DutyScheduleBrokers` e `RouletteDayBrokers` (com `Position`, que guarda a ordem
  da roleta), além de `MetaAdsExtraTabs` e `MetaAdsCampaignRegions`.
- Índices únicos: e-mail de usuário/conta, código de convite, data da roleta, data do plantão e (data, corretor) no `BrokerDaily`.
- Senhas guardadas apenas como hash PBKDF2-SHA256.

## Executar

Requisitos: .NET SDK 10 e Docker (SQL Server do `docker-compose.yml`).

O `docker-compose.yml` sobe o SQL Server 2022 (edição Developer) na porta `1433`, com os dados persistidos
no volume `sqlserver-data`.

```powershell
cd crm-app
Copy-Item .env.example .env        # senha do "sa" e porta; o .env não é versionado
docker compose up -d               # aguarde o status "healthy": docker compose ps
dotnet tool restore
dotnet run --project src/CrmApp.Api --launch-profile http
```

`ConnectionStrings:CrmDatabase` (em `appsettings.json` e `appsettings.Development.json`) aponta para
`localhost,1433` com o usuário `sa`. Se mudar a senha ou a porta no `.env`, ajuste também essas
connection strings. A senha padrão serve só para desenvolvimento local.

- Parar: `docker compose down`
- Apagar também os dados: `docker compose down -v` (na próxima execução a API recria o banco; rode com `--seed` para ter os dados de exemplo)

Em `Development`, ao iniciar, a API aplica as migrations. O seed com os dados de exemplo do `../crm-web/db.json`
(`Seed:DbJsonPath` em `appsettings.Development.json`) **só roda quando pedido**:

```powershell
dotnet run --project src/CrmApp.Api -- --seed
```

No Visual Studio, escolha o perfil **"http (com seed)"**; também vale a variável `Seed__Enabled=true`. Mesmo com o
parâmetro, cada parte só é importada se a tabela dela estiver vazia (principal: `Stages`; agenda: `Stands`; metas:
`Goals`; lançamentos: `Launches`; propostas: `Proposals`, só as de leads existentes). Sem o parâmetro, nenhum dado de
exemplo é criado: o banco limpo continua limpo. Para recomeçar do zero com os exemplos:

```powershell
dotnet ef database drop -f -p src/CrmApp.Infrastructure -s src/CrmApp.Api
dotnet run --project src/CrmApp.Api -- --seed
```

**Carga base, sem dados de exemplo** (`DbJsonSeeder.SeedBaseAsync`, também lida do `Seed:DbJsonPath`):

- `Seed:Base=true`: os cadastros sem os quais o sistema não funciona (etapas, origens, páginas de captação, faixas de
  renda, tipologias, stands, com os contadores zerados) e as configurações únicas `default` (Meta Ads e Parâmetros
  Caixa). Sem ela, um banco limpo responde "Stage 'encaminhar' não encontrado" / "MetaAdsSettings 'default' não
  encontrado".
- `Seed:DevUsers=true`: os logins de teste `*@mvpcrm.dev` (senha do `db.json`), com as contas da Equipe e os corretores.
- Cada grupo só é criado com a tabela vazia (ou o registro único ausente), então um banco com dados não é alterado e
  nada apagado volta sozinho. Roda depois do seed completo; como ele preenche `Stages`, o seed completo (`--seed`) só
  funciona antes, num banco vazio.
- O `docker-compose.yml` da raiz liga as duas (variáveis `Seed__Base` e `Seed__DevUsers`); a imagem leva o `db.json`
  em `/app/seed/db.json`.

- API: `http://localhost:5217/api`
- Documentação interativa (Scalar): `http://localhost:5217/scalar/v1`
- Swagger UI: `http://localhost:5217/swagger` (mesmo documento OpenAPI)
- OpenAPI: `http://localhost:5217/openapi/v1.json`

Nova migration:

```powershell
dotnet ef migrations add <Nome> -p src/CrmApp.Infrastructure -s src/CrmApp.Api -o Persistence/Migrations
```

## Testes

```powershell
dotnet test CrmApp.slnx                    # tudo
dotnet test tests/CrmApp.UnitTests         # só unidade
dotnet test tests/CrmApp.IntegrationTests  # só integração
```

Não precisam de SQL Server nem de Docker: os dois projetos usam o **EF Core InMemory**.

- **Unidade** (`CrmApp.UnitTests`): entidades (`Lead`, `Appointment`, `ScheduleShift`), `AccessContext`, o handler
  da regra dos 6 dias (`ReturnStaleLeadsCommand`) rodando com o `UnitOfWork` real e as consultas de Dashboard e
  Relatórios (`dashboardDaily`, `brokerDaily`, `brokerStats`, `leadHistory`, `sales`): dia de Brasília, contagens,
  marcos do funil, redistribuição, filtros e escopo de cada cargo (`ReportQueryTestBase` grava os eventos à mão).
  O Application e o Infrastructure liberam os tipos internos para este projeto (`InternalsVisibleTo`).
- **Integração** (`CrmApp.IntegrationTests`): `CrmApiFactory` (`WebApplicationFactory<Program>`) sobe a API inteira
  em memória, troca o SQL Server por um banco InMemory próprio de cada classe de teste e faz a carga base do
  `crm-web/db.json` com os logins de teste. O relógio é um `FakeTimeProvider` fixo em 10/12/2026 10:00 (Brasília);
  `factory.Clock.Advance(...)` avança o tempo, e o token JWT é validado nesse mesmo relógio. O worker de automação fica
  desligado; os testes mandam os comandos dele pelo `ISender` (`factory.WithScopeAsync`).
  Cobertos: login e 401; a jornada do lead (gerência encaminha → corretor recebe o alerta, inicia e agenda → depois de
  6 dias só o lead sem agendamento volta para a fila, com a nota); as rotas de Dashboard e Relatórios
  com um cenário montado pela própria API (`ReportsScenario`: números, filtros de equipe, corretor, origem, etapa e
  período, 401/403 e o escopo de gerente, regional e corretor);
  turnos de escala (201, 409 de sobreposição, 400, 403 por equipe e cargo, corretor vê só os seus); segurança do login
  (bloqueio por e-mail, limite por IP, troca de senha obrigatória, fim do token antigo ao trocar a senha).

O InMemory não roda SQL puro nem migrations e não confere restrições do banco (tamanho de coluna, FK): o que depende
do SQL Server continua precisando ser testado na API real.

## Rotas

Todas sob `/api`. Erros seguem ProblemDetails: `400` validação/regra, `401` sem token/token inválido ou
credenciais erradas no login, `403` sem permissão, `404` não encontrado, `409` conflito (duplicidade).

### Autenticação (JWT)

- **Todas as rotas exigem** `Authorization: Bearer <token>`, exceto `POST /api/auth/login` (e, em Development,
  `/openapi`, `/scalar` e `/swagger`). Fora de Development essas três rotas não existem.
- O login devolve `{ accessToken, tokenType: "Bearer", expiresAt, user }`. Token HS256 com as claims `sub` (id),
  `email`, `name`, `role` e `jti`; validade de `Jwt:ExpirationMinutes` (padrão 480 min).
- **A senha não é armazenada.** A tabela `Users` guarda apenas `PasswordHash`: PBKDF2-HMAC-SHA256 com salt
  aleatório e 600 mil iterações. O login recalcula o hash da senha informada e compara em tempo constante; e-mail
  inexistente também passa por uma verificação de hash, para o tempo de resposta não revelar quais e-mails existem.
- Perfil e senha (`/users/{id}`) só podem ser alterados pelo próprio usuário do token (senão `403`).
- **Limites do login** (`429` com `Retry-After`): até `Security:LoginRateLimit:PermitPerMinute` (10) tentativas por
  minuto por IP (o IP vem de `CF-Connecting-IP`, atrás da Cloudflare) e, por e-mail, `Security:LoginLockout:MaxFailures`
  (5) senhas erradas seguidas bloqueiam o e-mail por `LockoutMinutes` (15), inclusive e-mail inexistente. As contagens
  ficam em memória (reiniciar a API zera).
- **Carimbo de segurança**: o token leva a claim `sstamp`; a cada requisição a API confere se é o carimbo atual do
  usuário. Trocar a senha gera outro carimbo, o que encerra as outras sessões (token antigo → `401`).
- **Troca de senha obrigatória** (`mustChangePassword` no `user` do login): login criado pela gerência (senha informada
  ou `Skip@Pass`) e, com `Seed:DevUsersMustChangePassword=true` (produção), os logins de teste. Até trocar, só
  `GET /auth/me` e `PUT /users/{id}/password` respondem; as demais rotas devolvem `403` com `code =
  password-change-required`. A senha nova não pode ser `Skip@Pass`.
- Chave de assinatura: `Jwt:SigningKey` (mínimo 32 bytes; a API não sobe sem ela). Em Development há uma chave
  de desenvolvimento em `appsettings.Development.json`; em produção use a variável de ambiente `Jwt__SigningKey`.
- No Scalar ou no Swagger, use "Authorize" com o `accessToken` do login (no Swagger ele fica salvo ao recarregar a página).

### Cargos e equipes (o que cada login enxerga)

O login é ligado a uma **conta da Equipe** (`accounts.userId`); o cargo e a equipe vêm dela. Sem conta ligada, as rotas
por equipe respondem 403. O login devolve `access: { accountId, role, teamId, brokerId, seesAllTeams }`.

| Cargo | Enxerga | Opera |
|---|---|---|
| `gerente-regional`, `diretor`, `superadmin` | Todas as equipes (as mesmas telas do gerente, com os dados de todos) | Escolhe a equipe com `managerId` (query no GET, corpo no POST/PATCH) |
| `gerente` | A própria equipe: ele e os corretores com `managerId` = id da conta dele | Roleta, planilha, leads e corretores da equipe |
| `corretor` | Só os próprios dados (leads com `brokerId` dele, a própria conta) | — |

- A equipe é a conta do gerente: `accounts.managerId` (corretor), `leads.managerId`, `rouletteDays.managerId` (uma
  roleta por data **e equipe**; sem `managerId` é a **Roleta Geral**, uma por data, montada por quem vê todas as
  equipes com corretores de qualquer equipe), `leadImports.managerId` e `teamSheets.id`. Para quem vê todas,
  `GET /rouletteDays` sem `managerId` devolve a Roleta Geral.
- Já aplicam a regra: `/leads`, `/accounts`, `/rouletteDays`, `/metaAdsSettings` (+ `/test`) e `/leadImports`. Lead
  ou conta de outra equipe responde 404; pedir outra equipe (`managerId`) sem ver todas responde 403. **Ainda não
  aplicam** (mostram tudo): agenda, propostas, metas.
- **Dashboard e Relatórios são abertos a todos os cargos** (competitividade): `GET /dashboardDaily`, `/brokerDaily`,
  `/brokerStats`, `/leadHistory` (com nome e telefone), `/sales` (com o cliente), `/dailyQueue`, `/interactions` e
  `/teams` devolvem os dados de todas as equipes para qualquer conta ativa; `managerId` e `brokerId` só filtram (nunca
  403). Agir continua restrito: concluir tarefa ou registrar contato num item de outro corretor → 403.
- **Quem cadastra quem** (contas, também ao promover): gerente cadastra corretores (sempre na equipe dele); gerente
  regional cadastra gerentes e corretores; diretor e superadmin, todos os cargos. Corretor não cadastra ninguém, nem
  gera ou revoga convites (403). A troca de equipe (`managerId`) é de quem vê todas.
- **Corretor encaminhando**: o corretor só passa um lead dele para um corretor ativo (ou o gerente) da própria equipe
  (400 fora da equipe; 403 para devolver à fila). O lead guarda `forwardedByBrokerId`: o corretor continua vendo-o
  em `GET /leads` (aba "Encaminhados por mim"), mas editar volta 404. `GET /brokers` traz o `managerId` de cada
  corretor.
- **Importação e planilha do corretor**: `GET /metaAdsSettings` também responde ao corretor (planilha da equipe dele,
  só leitura; `PATCH` e `/test` seguem 403). `POST /leadImports` aceita do corretor `meta-ads` (sincroniza a planilha
  da equipe) e `texto`, mas não `planilha` (403); o pedido grava `brokerId` (os leads do texto ficam com ele) e
  `GET /leadImports` devolve ao corretor só os pedidos dele.
- **Sincronização da conta agregadora**: regional, diretor e superadmin podem pedir `POST /leadImports`
  `{ source: "meta-ads" }` sem `managerId`: o ciclo lê as planilhas de todas as equipes (cada lead vai para a equipe
  dona da planilha) e conclui o pedido com o total; falha só se nenhuma planilha puder ser lida.
- **Leads do corretor**: o corretor pode excluir os leads que estão com ele (`DELETE /leads/{id}`; os que encaminhou → 403).
- **Agenda do corretor**: `GET /appointments` devolve só os compromissos dele; ver, editar ou excluir o de outro
  volta 404; agendar lead que não é dele volta 400; o compromisso é sempre dele (`brokerId` enviado é ignorado na
  criação e passar para outro corretor volta 403). Para os demais cargos a agenda segue sem filtro.
- **Performance do Dia do corretor**: vê a fila, os contatos e as vendas de todos; concluir tarefa
  (`PATCH /dailyQueue/{id}`) ou registrar contato (`POST /interactions`) num item de outro corretor → 403.
- **Metas do corretor**: `GET /goals` devolve a meta da equipe e a individual dele; `PUT /goals/team/{mês}` é da
  gerência (403); `GET /demandMetrics` calcula realizado e taxas só com os leads dele.
- **Perfil do corretor**: `PATCH /users/{id}` não troca o e-mail de acesso do corretor (403; quem troca é a gerência). Conta ativa com e-mail ganha login (senha informada ou `Skip@Pass`) e, se corretor ou gerente, o
  cadastro de corretor (`brokers`) para entrar na roleta. Gerente com corretores, leads ou roletas não pode ser
  excluído (409).
- Logins de teste do seed (senha `demo1234`): `regional@mvpcrm.dev` (Gerente Regional), `gerente@mvpcrm.dev` (Laura,
  equipe com 29 leads), `gerente2@mvpcrm.dev` (Mikaelly, 31 leads), `corretor@mvpcrm.dev` (Arthur, equipe da Laura) e
  `corretor@jpaivaimob.com.br` (João Paiva, diretor).

### Autenticação e usuários
| Método | Rota | Descrição |
|---|---|---|
| POST | `/auth/login` | Público. `{ email, password }` → `{ accessToken, tokenType, expiresAt, user, access }` (401 se inválido, 429 com tentativas demais) |
| GET | `/auth/me` | Usuário dono do token |
| GET | `/users/{id}` | Perfil do usuário |
| PATCH | `/users/{id}` | Próprio usuário: `name`, `email`, `phone`, `creci`, `whatsappConnected` |
| PUT | `/users/{id}/password` | Próprio usuário: `{ currentPassword, newPassword }` → 200 com um login novo (mesmo formato do `/auth/login`; o token anterior deixa de valer). 400 se a senha atual não confere ou a nova é a padrão |

### Pipeline e leads
| Método | Rota | Descrição |
|---|---|---|
| GET | `/leads?stageId=&originId=&brokerId=` | Lista leads (filtros opcionais) |
| GET | `/leads/board` | Quadro do pipeline, paginado por coluna. Gerente: a equipe dele; gerente regional: só os leads sem equipe (os dele), salvo com `managerId`; diretor e superadmin: todos |
| GET | `/leads/{id}` | Detalhe |
| POST | `/leads` | Cadastro completo → 201 |
| PATCH | `/leads/{id}` | Parcial: mover etapa (`stageId`), atribuir corretor (`brokerId`), trocar origem/`notes`... |
| DELETE | `/leads/{id}` | Exclui → 204 |
| GET | `/stages` | Etapas em ordem |
| GET / PATCH | `/stages/{id}` | Detalhe / ajusta `total` |
| GET | `/leadHistory?brokerId=&originId=&stageId=&createdFrom=&createdTo=` | Base histórica (relatórios), de todas as equipes para todos os cargos; cada registro traz `managerId` (equipe do lead) |

### Cadastros de apoio
| Método | Rota | Descrição |
|---|---|---|
| GET | `/brokers`, `/brokers/{id}` | Corretores |
| GET | `/origins`, `/origins/{id}` | Origens oficiais |
| PATCH | `/origins/{id}` | `name`, `leadCount` |
| GET | `/originVariants` | Variantes legadas de origem |
| DELETE | `/originVariants/{id}` | Remove variante após unificar → 204 |
| GET | `/sourcePages` | Páginas de captação |
| GET | `/incomeRanges` | Faixas de renda |
| GET | `/typologies` | Tipologias |

### Dashboard e relatórios
| Método | Rota | Descrição |
|---|---|---|
| GET | `/dashboardDaily?from=&to=&managerId=&brokerId=` | Consolidado diário da equipe (`stagePassages`, `originLeads` como mapas); `managerId` filtra a equipe e `brokerId` o corretor do lead (qualquer cargo) |
| GET | `/brokerDaily?from=&to=&brokerId=` | Consolidado diário por corretor |
| GET | `/leadsReceived` | Leads recebidos por dia e planilha (`sheets`, `days`); só gerente regional, diretor e superadmin |
| GET | `/brokerStats` | Indicadores atuais por corretor |
| GET | `/sales?brokerId=&from=&to=` | Vendas concluídas de todas as equipes |
| GET | `/teams` | Equipes ativas (`id` e nome do gerente), para o filtro "Equipe" do Dashboard e dos Relatórios |
| GET | `/dutySchedule?from=&to=` | Escala de plantão (`brokerIds` em ordem) |

### Performance do dia
| Método | Rota | Descrição |
|---|---|---|
| GET | `/dailyQueue?brokerId=&kind=&pending=` | Fila de trabalho (`kind`: tarefa, lead, visita) |
| GET / PATCH | `/dailyQueue/{id}` | Detalhe / `completedAt`, `lastContactAt` |
| GET | `/interactions?queueItemId=&brokerId=` | Contatos registrados |
| POST | `/interactions` | Registra contato e atualiza `lastContactAt` do item na mesma transação → 201 |

### Agenda (stands e visitas)
| Método | Rota | Descrição |
|---|---|---|
| GET | `/stands` | Stands de vendas |
| GET | `/appointments?from=&to=&brokerId=&standId=&leadId=&status=&kind=&pending=` | Agendamentos em ordem cronológica (`from`/`to`: dias inclusivos, horário de Brasília; `pending=true`: só `agendada`/`confirmada`). Retornos pendentes: `?kind=retorno&pending=true` |
| GET | `/appointments/{id}` | Detalhe (inclui `leadName` e `leadPhone`) |
| POST | `/appointments` | `{ title, kind, standId, leadId, brokerId?, scheduledAt, durationMinutes?, notes?, alertMinutes?, status? }` → 201 |
| PATCH | `/appointments/{id}` | Parcial: reagendar, trocar stand/corretor/lead, editar dados ou mudar `status` |
| DELETE | `/appointments/{id}` | Exclui → 204 |
| GET | `/scheduleShifts?from=&to=&brokerId=` | Turnos de escala por data e hora (corretor: só os dele; gerente: os da equipe) |
| POST | `/scheduleShifts` | Gerência: `{ brokerId, kind, description?, date, startsAt, endsAt }` (`"08:00:00"`) → 201; 409 se o corretor já tiver turno sobreposto no dia; 403 para corretor de outra equipe |
| DELETE | `/scheduleShifts/{id}` | Gerência: remove o turno → 204 |

- Turno de escala `kind`: `plantao-stand`, `plantao-online`, `acao-externa`.
- `kind`: `visita`, `proposta`, `stand`, `retorno`. `status`: `agendada` (padrão), `confirmada`, `realizada`,
  `nao-compareceu`, `cancelada`. `alertMinutes`: subconjunto de `[60, 30, 5, 0]` (padrão: todos).
- O lead é obrigatório; sem `brokerId`, o agendamento fica com o corretor do lead.
- O início deve ficar entre 07:00 e 22:00 (horário de Brasília) e a duração entre 15 e 240 min (padrão 60) → 400.
- Um corretor não pode ter dois compromissos não cancelados com horários sobrepostos → 409.

### Geração de demanda (metas)
| Método | Rota | Descrição |
|---|---|---|
| GET | `/goals?month=&scope=&userId=` | Metas (`month` = aaaa-mm; `scope` = `equipe` ou `individual`) |
| PUT | `/goals/team/{month}` | Cria ou substitui a meta da equipe no mês: `{ vgvTarget, visitsTarget, foldersTarget }` |
| PUT | `/goals/me/{month}` | Cria ou substitui a meta individual do usuário do token |
| GET | `/demandMetrics?month=&brokerId=` | Realizado do mês (leads, visitas agendadas/realizadas, pastas, vendas, VGV) e taxas de conversão, a partir do `leadHistory` |

- Uma meta de equipe por mês e uma individual por usuário/mês (índice único). Valores negativos ou mês inválido → 400.
- Taxas (0 a 1, `null` sem base): agendamentos ÷ leads, visitas ÷ agendamentos, vendas ÷ visitas, contando eventos
  dentro do mês. Se o mês não tem base para alguma delas, usa os últimos 3 meses (`ratesBasis = ultimos-3-meses`).

### Lançamentos (empreendimentos e espelho de vendas)
| Método | Rota | Descrição |
|---|---|---|
| GET | `/launches?status=` | Lançamentos (destaques primeiro, depois por nome), cada um com `units` = `{ total, available, reserved, sold }` |
| GET | `/launches/{id}` | Detalhe |
| POST | `/launches` | `{ name, status?, neighborhood, city, state?, address?, deliveryForecast?, priceFrom?, constructionProgress?, areaMin?, areaMax?, bedroomsMin?, bedroomsMax?, parkingMin?, parkingMax?, description?, coverImageUrl?, amenities?, differentials?, isFeatured? }` → 201 |
| PATCH | `/launches/{id}` | Parcial: qualquer campo acima |
| DELETE | `/launches/{id}` | Exclui o lançamento e as suas unidades → 204 |
| GET | `/launchUnits?launchId=&status=` | Unidades do espelho de vendas |
| GET | `/launchUnits/{id}` | Detalhe |
| POST | `/launchUnits` | `{ launchId, code, area?, price?, status? }` → 201 |
| PATCH | `/launchUnits/{id}` | Reservar/vender/liberar (`status`) ou corrigir `code`, `area`, `price` |
| DELETE | `/launchUnits/{id}` | Exclui a unidade → 204 |

- `status` do lançamento: `breve-lancamento`, `em-construcao` (padrão), `fase-final`, `pronto-morar`. Status da unidade:
  `disponivel` (padrão), `reservada`, `vendida`.
- Nome do lançamento único (409); código da unidade único dentro do lançamento (409).
- Lançamento com propostas comerciais não pode ser excluído (409).
- `state` = UF com 2 letras (padrão `SP`); `constructionProgress` de 0 a 100; faixas com mínimo ≤ máximo e sem
  negativos; `coverImageUrl` precisa ser http(s) → 400. `amenities`/`differentials` são listas de textos.

### Propostas comerciais
| Método | Rota | Descrição |
|---|---|---|
| GET | `/proposals?brokerId=&table=&status=&leadId=&launchId=` | Propostas da mais recente para a mais antiga, com `developmentName`, `clientName` e `clientPhone` resolvidos. `images` vem vazio; `imageCount` diz quantas há |
| GET | `/proposals/{id}` | Detalhe, com `images` |
| POST | `/proposals` | `{ table, launchId? \| developmentName, unit, typology?, parkingSpaces?, leadId? \| clientName, clientPhone?, brokerId?, listPrice?, salePrice, itbiBonus?, notes?, status?, simulation?, scenarios?, images? }` → 201 |
| PATCH | `/proposals/{id}` | Parcial: `status` ou qualquer dado da proposta. `images`, quando enviado, substitui todas |
| GET | `/caixaSettings` | Parâmetros Caixa (Gerente) usados pelo montador |
| PUT | `/caixaSettings` | Substitui os parâmetros: `{ pricePercent, sacPercent, sbpeAnnualRate, sbpeMaxTermMonths, constructionMonthlyRate, postConstructionMonthlyRate, defaultFinancedPercent, maxIncomeCommitment, mcmvBands: [{ name, maxIncome, propertyCeiling, maxFinancing?, annualRate, maxTermMonths }] }` |
| DELETE | `/proposals/{id}` | Exclui → 204 |

- `table`: `caixa` (Banco Caixa), `direta` (Direta Construtora), `especial` (Especial sem correção). `status`:
  `rascunho`, `enviada` (padrão), `aceita`, `recusada`.
- Empreendimento: `launchId` (nome vem do lançamento) **ou** `developmentName` livre. Cliente: `leadId` (nome e
  telefone vêm do lead) **ou** `clientName`/`clientPhone` livres. Sem `brokerId`, usa o corretor do lead.
- `salePrice` > 0; `listPrice` (valor de tabela, "De R$ ...") não pode ser menor que `salePrice` → 400. A diferença é o
  desconto concedido.
- `itbiBonus` (ITBI + registro bonificados) só é aceito com `table = caixa` → 400.
- `simulation` guarda só as **entradas** da simulação do montador (os valores calculados são refeitos no crm-web com
  os Parâmetros Caixa): `{ program (mcmv|sbpe), amortization (price|sac), clientIncome, appraisalValue,
  financedPercent, actValue, deliveryForecast "aaaa-mm", signals: [{ value, month "aaaa-mm", annual }],
  installmentCount, constructionMonths, installmentStart (auto|contrato|personalizada), installmentStartMonth }`.
  Caixa exige `program` e `amortization` (e zera `financedPercent`); Direta/Especial exigem `financedPercent` de 0 a
  100 (e zeram os campos da Caixa). Até 3 sinais com valor > 0 e mês; prazo de 1 a 84; meses de obra entre 0 e o
  prazo → senão 400. Gravada como JSON na coluna `Simulation`.
- `scenarios`: até 3 `{ title, highlight?, downPayment?, financing?, downPaymentDetail?, postKeyInstallment?, system
  (price|sac), note? }` (coluna JSON `Scenarios`).
- `images`: até 6 `{ fileName, dataUrl }` com `data:image/jpeg|png|webp;base64,...` de até 3 milhões de caracteres
  (o crm-web reduz a imagem antes). Ficam na tabela `ProposalImages` (cascata com a proposta), para a listagem não
  carregar os megabytes.
- Parâmetros Caixa (`CaixaSettings`, registro único): percentuais entre 0 e 100, taxas entre 0 e 100, prazos de 1 a
  600 meses, ao menos uma faixa do MCMV e rendas máximas diferentes → senão 400. O seed (`caixaSettings` do
  `db.json`) traz valores iniciais para conferir: Price 80%, SAC 90%, SBPE 11,49% a.a. em 420 meses, correção da
  entrada 0,5% a.m. na obra e 1,5% a.m. depois, e as faixas 1 a 4 do MCMV (a 4 com teto de imóvel de R$ 600 mil e
  de financiamento de R$ 440 mil, como no modelo).
- Excluir o lead exclui as suas propostas (cascata); o corretor não pode ser excluído com propostas.

### Importação
| Método | Rota | Descrição |
|---|---|---|
| GET | `/leadImports` | Importações (mais recentes primeiro) |
| GET | `/leadImports/{id}` | Uma importação com `status` e `log` (registro passo a passo: `{ level: info\|sucesso\|aviso\|erro, text }`); a tela da sincronização acompanha o pedido por aqui |
| POST | `/leadImports` | Solicita importação (`planilha` .xlsx/.csv até 10 MB, `texto`, `meta-ads`) → status `pendente` |

### Equipe e configurações
| Método | Rota | Descrição |
|---|---|---|
| GET | `/accounts?status=&role=` | Contas da equipe |
| GET | `/accounts/{id}` | Detalhe |
| POST | `/accounts` | Adiciona membro manual (status padrão `ativo`) → 201 |
| PATCH | `/accounts/{id}` | Aprovar/reprovar/suspender (`status`), `passwordResetRequestedAt`, dados |
| DELETE | `/accounts/{id}` | Exclui → 204 |
| GET | `/inviteCodes` | Códigos de convite |
| POST | `/inviteCodes` | `{ code, maxUses, isDefault }` → 201 (409 se o código já existir) |
| PATCH | `/inviteCodes/{id}` | Revogar (`revokedAt`), `uses`, `maxUses`, `isDefault` |
| GET | `/rouletteDays?date=` | Roleta do dia |
| GET | `/rouletteDays/{id}` | Detalhe |
| POST | `/rouletteDays` | `{ date, brokerIds, isActive? }` → 201 (409 se já existir roleta na data) |
| PATCH | `/rouletteDays/{id}` | `brokerIds`, `nextIndex`, `distributedCount`, `isActive` ("Roleta Ativa"; padrão `true`) |
| GET / PATCH | `/metaAdsSettings` | Configuração única da integração Meta Ads (inclui `sheetId` e `serviceAccountEmail` da planilha Google) |
| POST | `/metaAdsSettings/test` | Testar Conexão: abre a planilha com a chave do servidor e lê todas as abas com a mesma leitura da sincronização → `{ success, message, spreadsheetTitle, tabs: [{ name, headers, missingColumns, imported }] }` (sempre 200; `success` = alguma aba tem leads; `headers` vem vazio na aba sem cabeçalho) |
| GET | `/metaAdsSettings/sheets` | Planilhas lidas que o usuário vê (as da equipe, ou todas para quem vê todas): `{ managerId, teamName, sheetId, sheetTitle, lastSyncAt, addedBy (link\|compartilhamento), leadCount }`. Uma equipe pode ter várias. Lista acima da tabela do Armazenamento |
| DELETE | `/metaAdsSettings/sheets/{sheetId}/leads` | O botão "Excluir leads" do bloco da planilha no Armazenamento: apaga os leads importados dela (`Leads.SourceSheetId`, na equipe dela), em qualquer etapa → `{ deletedLeads }`. A planilha **continua sendo lida**: os leads novos entram, e os apagados ficam em `DeletedSheetLeads` para não voltarem (mesmo id do Meta nunca; mesmo telefone ou e-mail, só num cadastro com `created_time` posterior à exclusão). Gerente: só as da equipe dele; corretor 403 |
| GET | `/metaAdsSettings/receivedSheets` | Planilhas recebidas por compartilhamento → `{ pending, recentlyLinked (7 dias), checkedAt, checkMessage, serviceAccountEmail }`. Gerente vê as sem equipe sugerida e as da equipe dele; corretor 403 |
| POST | `/metaAdsSettings/receivedSheets/{id}/link` | `{ managerId? }`: **adiciona** a planilha recebida à equipe (gerente: a dele; quem vê todas escolhe), sem tirar as que ela já tem, e acorda a sincronização. 409 se outra equipe já usa a planilha |
| POST | `/metaAdsSettings/receivedSheets/{id}/discard` | Descarta a planilha recebida (não volta enquanto continuar compartilhada) |

#### Planilha Google do Meta Ads (service account)

- **Uma service account do sistema** lê as planilhas de todas as equipes: cada gerente cola o link da planilha dele e a
  compartilha (Leitor) com o e-mail dela, que a API devolve em `serviceAccountEmail` (somente leitura; null sem chave).
  Nenhum segredo de gerente é guardado.
- `GET/PATCH /metaAdsSettings` junta a parte da **empresa** (`metaAdsSettings`: app, `syncIntervalMinutes`,
  `campaignRegions`... — só quem vê todas as equipes altera) com a **planilha da equipe** (`teamSheets`: `sheetId`,
  `mainTab`, `extraTabs`, `lastSync` — gerente da equipe ou quem vê todas). `sheetId`: trecho entre `/d/` e `/edit`
  da URL (20 a 100 letras, números, `-`, `_`); `null`/vazio remove → senão 400.
- A **chave privada** da service account nunca vai para o banco nem para o git: configure
  `GoogleSheets:CredentialsPath` (caminho do JSON baixado do Google Cloud, fora do repositório) ou
  `GoogleSheets:CredentialsJson` por variável de ambiente (`GoogleSheets__CredentialsPath`). Sem chave a API sobe
  normalmente e o teste avisa.
- A planilha precisa estar compartilhada com o e-mail da service account (Leitor) e a Google Sheets API ativada no
  projeto do Google Cloud. Cota padrão: 60 leituras/min por conta (a service account é uma só; 300/min por projeto). Cada
  planilha usa 2 leituras por ciclo: cerca de 30 planilhas a 1 min (60 a 2 min). Cota é por minuto (sem limite diário);
  acima dela o Google responde 429 e o ciclo seguinte tenta de novo.
- **Planilha por compartilhamento, sem colar link** (`ReceivedSheets`): a cada ciclo a API lista no **Google Drive** as
  planilhas que a service account enxerga (`files.list`, 1 chamada, escopo `drive.metadata.readonly`: só nome e quem
  compartilhou). Planilha nova compartilhada por um **gerente ativo** (e-mail de quem compartilhou = e-mail do login,
  sem diferença de maiúsculas) é **adicionada** sozinha às planilhas da equipe dele. E-mail que não é de gerente fica
  `pendente` para alguém adicionar ou descartar no cartão "Planilhas Recebidas" do Armazenamento. Pendente que deixa de
  ser compartilhada some. Exige a **Google Drive API**
  ativada no mesmo projeto; sem ela o Google responde 403 e o aviso aparece no cartão (`checkMessage`), sem afetar a
  leitura das planilhas.
- Cliente HTTP com **Refit** (`Infrastructure/Integrations/GoogleSheets`): o token vem do fluxo de service account
  (JWT RS256 trocado em `oauth2.googleapis.com/token`, escopos `spreadsheets.readonly` e `drive.metadata.readonly`) e fica
  em cache até expirar.
- O JSON da API do Google é lido com metadados gerados em compilação (`GoogleJsonContext`): o Refit 18 não usa
  reflexão. Todo tipo de resposta novo precisa de um `[JsonSerializable]` lá.

#### Automação de leads (`CrmApp.Workers/LeadAutomationWorker`)

Um `BackgroundService` repete um ciclo a cada `syncIntervalMinutes` da configuração do Meta Ads (padrão **1 min**:
2 a 3 chamadas ao Google por ciclo, longe da cota de 60 leituras/min por usuário). "Sincronizar Planilha Agora"
(`POST /leadImports` com `source: meta-ads`) acorda o ciclo na hora. Cada etapa roda num escopo próprio, e a falha
de uma não bloqueia as outras:

1. **Sincronização** (`SyncMetaAdsSheetCommand`): para cada equipe, lê **cada uma das planilhas dela** (`LeadSheets`: a do link e
   as recebidas por compartilhamento; cada lead guarda a sua em `SourceSheetId`) e, em cada planilha, **todas as abas** (`values:batchGet`) menos as
   marcadas como inativas em `extraTabs`, e importa as de leads (o nome da
   aba não importa; `mainTab` não é mais usado na leitura). A leitura é a mesma do arquivo enviado (`SpreadsheetLeadRows`, ver
   "Leitura das abas" abaixo); as outras abas são puladas sem erro. O pedido manual passa a
   `processando` ao ser pego e termina com o `log` (abas lidas e puladas, colunas não encontradas, até 20 linhas com erro por aba,
   totais). Grava também o nome e a última leitura de cada planilha (`LeadSheets`). Em cada aba de leads,
   cria os leads novos em Encaminhar, com origem `meta-ads`, temperatura
   quente e NC1. A data vem de `created_time`. Região vem de `campaign_name`, ou da tabela de conversão quando vem
   `c:<id>`. Objetivo vira finalidade; a renda vira uma faixa. O lead entra na equipe dona da planilha. É
   **duplicado** quem tem o mesmo id do Meta (`externalId`, índice único, em qualquer equipe) ou o mesmo telefone ou
   e-mail de um lead **da equipe**; um duplicado nunca altera o lead existente. A falha de uma equipe não para as outras.
   Grava `lastSync` (com `message` em falha ou aviso) e conclui os pedidos manuais pendentes (`erro` se falhou).
   Sem planilha ou chave configurada, só registra falha quando há pedido manual.

   **Leitura das abas** (sincronização, "Testar Conexão" e upload em Importar Leads):
   - **Com cabeçalho** (primeira linha com dados): colunas pelo nome, sem diferença de maiúsculas, acentos, espaços ou
     pontuação. Mínimo: nome (`full_name`, `nome`, `nome_completo`, `cliente`...) e telefone (`numero_do_whatsapp`,
     `phone_number`, `work_phone_number`, `telefone`, `celular`...) ou e-mail. Lista completa em `SpreadsheetLeadRows.cs`.
   - **Cabeçalho do Meta sem coluna conhecida de nome ou contato** (duas ou mais colunas como `id`, `created_time`, `ad_id`): as
     colunas conhecidas pelo nome, o resto pelo conteúdo das células.
   - **Sem cabeçalho**: telefone, e-mail, renda (`r$`), objetivo e os campos do Meta (`l:` id, `c:` campanha, data) pelo
     conteúdo; o nome é o texto antes do telefone, ou a coluna que menos se repete na aba. Na sincronização, a aba só entra se
     pelo menos metade das linhas tiver nome e contato. Sem a data do Meta, vale a hora da importação.
   - Abas de **vagas de emprego** são puladas (aviso no `log`).
2. **Devolução** (`ReturnStaleLeadsCommand`): lead com corretor numa etapa antes da visita (Encaminhar até Agendar) há
   mais de `LeadAutomation:ReturnAfterDays` (6 dias corridos, contados do `assignedAt`) sem agendamento volta para a
   fila (Encaminhar, sem corretor, `returnedToPoolAt`), com uma nota no histórico. **Só agendamento segura o lead**: um
   compromisso da Agenda não cancelado criado depois que o corretor recebeu o lead. Mudar de etapa não conta. Leads
   sem `assignedAt` não são afetados.
3. **Distribuição** (`DistributePoolLeadsCommand`): os leads da fila que entraram **hoje** (criados ou devolvidos), de
   Meta ADS / Lead MVP / Site, recebem o próximo corretor, na ordem de chegada: pela Roleta de hoje da equipe do lead
   (sem roleta em funcionamento, esperam na fila da equipe) ou, se o lead não tem equipe (é do regional), pela
   **Roleta Geral**, que nunca distribui leads de uma equipe. Pela Roleta Geral o lead
   passa para a equipe do corretor que o recebe (o mesmo vale ao encaminhar pelo `PATCH /leads/{id}` feito por quem vê
   todas as equipes). Um devolvido não volta para o mesmo corretor se houver outro. Leads de dias anteriores ficam
   para a distribuição manual.

Configuração (`LeadAutomation`): `Enabled` (padrão `true`; deixe ligado em **uma** instância só),
`StartupDelaySeconds` (15) e `ReturnAfterDays` (6). `assignedAt`, `returnedToPoolAt` e `externalId` saem no JSON do
lead e são preenchidos pela API (encaminhar pelo `PATCH /leads/{id}` com `brokerId` também grava `assignedAt`).

## Integração com o crm-web

O `crm-web` já consome esta API: o proxy do Vite encaminha `/api` para `http://localhost:5217`, o login usa
`POST /api/auth/login` e o token vai como Bearer em todas as chamadas (`crm-web/src/services/api.ts`).
No `crm-web`, `pnpm start` sobe só o Vite; a API sobe à parte com `pnpm api` (ou `dotnet run`).
