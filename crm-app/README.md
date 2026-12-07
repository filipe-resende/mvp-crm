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
   └─ CrmApp.Api/             Controllers, tratamento de erros (ProblemDetails), OpenAPI/Scalar/Swagger UI
```

Dependências: `Api → Application + Infrastructure`, `Infrastructure → Application`, `Application → Domain`.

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
- Apagar também os dados: `docker compose down -v` (na próxima execução a API recria o banco e refaz o seed)

Em `Development`, ao iniciar, a API aplica as migrations e, **se o banco estiver vazio**, importa o
`../crm-web/db.json` (`Seed:DbJsonPath` em `appsettings.Development.json`). Módulos adicionados depois têm
seed próprio: os exemplos da agenda (`stands` e `appointments`) entram quando a tabela `Stands` está vazia, as metas (`goals`) quando `Goals` está vazia e os lançamentos (`launches` e `launchUnits`) quando `Launches` está vazia e as propostas (`proposals`) quando `Proposals` está vazia,
mesmo num banco que já tinha dados. Para recomeçar do zero:

```powershell
dotnet ef database drop -f -p src/CrmApp.Infrastructure -s src/CrmApp.Api
```

- API: `http://localhost:5217/api`
- Documentação interativa (Scalar): `http://localhost:5217/scalar/v1`
- Swagger UI: `http://localhost:5217/swagger` (mesmo documento OpenAPI)
- OpenAPI: `http://localhost:5217/openapi/v1.json`

Nova migration:

```powershell
dotnet ef migrations add <Nome> -p src/CrmApp.Infrastructure -s src/CrmApp.Api -o Persistence/Migrations
```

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
- Chave de assinatura: `Jwt:SigningKey` (mínimo 32 bytes; a API não sobe sem ela). Em Development há uma chave
  de desenvolvimento em `appsettings.Development.json`; em produção use a variável de ambiente `Jwt__SigningKey`.
- No Scalar ou no Swagger, use "Authorize" com o `accessToken` do login (no Swagger ele fica salvo ao recarregar a página).

### Autenticação e usuários
| Método | Rota | Descrição |
|---|---|---|
| POST | `/auth/login` | Público. `{ email, password }` → `{ accessToken, tokenType, expiresAt, user }` (401 se inválido) |
| GET | `/auth/me` | Usuário dono do token |
| GET | `/users/{id}` | Perfil do usuário |
| PATCH | `/users/{id}` | Próprio usuário: `name`, `email`, `phone`, `creci`, `whatsappConnected` |
| PUT | `/users/{id}/password` | Próprio usuário: `{ currentPassword, newPassword }` → 204 (400 se a senha atual não confere) |

### Pipeline e leads
| Método | Rota | Descrição |
|---|---|---|
| GET | `/leads?stageId=&originId=&brokerId=` | Lista leads (filtros opcionais) |
| GET | `/leads/{id}` | Detalhe |
| POST | `/leads` | Cadastro completo → 201 |
| PATCH | `/leads/{id}` | Parcial: mover etapa (`stageId`), atribuir corretor (`brokerId`), trocar origem/`notes`... |
| DELETE | `/leads/{id}` | Exclui → 204 |
| GET | `/stages` | Etapas em ordem |
| GET / PATCH | `/stages/{id}` | Detalhe / ajusta `total` |
| GET | `/leadHistory?brokerId=&originId=&stageId=&createdFrom=&createdTo=` | Base histórica (relatórios) |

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
| GET | `/dashboardDaily?from=&to=` | Consolidado diário da equipe (`stagePassages`, `originLeads` como mapas) |
| GET | `/brokerDaily?from=&to=&brokerId=` | Consolidado diário por corretor |
| GET | `/brokerStats` | Indicadores atuais por corretor |
| GET | `/sales?brokerId=&from=&to=` | Vendas concluídas |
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
| GET | `/proposals?brokerId=&table=&status=&leadId=&launchId=` | Propostas da mais recente para a mais antiga, com `developmentName`, `clientName` e `clientPhone` resolvidos |
| GET | `/proposals/{id}` | Detalhe |
| POST | `/proposals` | `{ table, launchId? \| developmentName, unit, typology?, parkingSpaces?, leadId? \| clientName, clientPhone?, brokerId?, listPrice?, salePrice, itbiBonus?, notes?, status? }` → 201 |
| PATCH | `/proposals/{id}` | Parcial: `status` ou qualquer dado da proposta |
| DELETE | `/proposals/{id}` | Exclui → 204 |

- `table`: `caixa` (Banco Caixa), `direta` (Direta Construtora), `especial` (Especial sem correção). `status`:
  `rascunho`, `enviada` (padrão), `aceita`, `recusada`.
- Empreendimento: `launchId` (nome vem do lançamento) **ou** `developmentName` livre. Cliente: `leadId` (nome e
  telefone vêm do lead) **ou** `clientName`/`clientPhone` livres. Sem `brokerId`, usa o corretor do lead.
- `salePrice` > 0; `listPrice` (valor de tabela, "De R$ ...") não pode ser menor que `salePrice` → 400. A diferença é o
  desconto concedido.
- `itbiBonus` (ITBI + registro bonificados) só é aceito com `table = caixa` → 400.
- Excluir o lead exclui as suas propostas (cascata); o corretor não pode ser excluído com propostas.

### Importação
| Método | Rota | Descrição |
|---|---|---|
| GET | `/leadImports` | Importações (mais recentes primeiro) |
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
| POST | `/rouletteDays` | `{ date, brokerIds }` → 201 (409 se já existir roleta na data) |
| PATCH | `/rouletteDays/{id}` | `brokerIds`, `nextIndex`, `distributedCount` |
| GET / PATCH | `/metaAdsSettings` | Configuração única da integração Meta Ads |

## Integração com o crm-web

O `crm-web` já consome esta API: o proxy do Vite encaminha `/api` para `http://localhost:5217`, o login usa
`POST /api/auth/login` e o token vai como Bearer em todas as chamadas (`crm-web/src/services/api.ts`).
No `crm-web`, `pnpm start` sobe só o Vite; a API sobe à parte com `pnpm api` (ou `dotnet run`).
