# System Patterns — API (`crm-app`)

## Visão geral

```
React (Vite :5173) ──/api──► API .NET (:5217) ──► SQL Server (Docker :1433, banco CrmApp)
```

- Todas as rotas ficam sob `/api` e usam os **mesmos nomes de coleção do antigo json-server** (`/leads`,
  `/dashboardDaily`, `/rouletteDays`...), em camelCase.
- Todas exigem `Authorization: Bearer <jwt>`, exceto `POST /api/auth/login` (e `/openapi`, `/scalar`, `/swagger` em
  Development). A política de fallback do ASP.NET exige usuário autenticado; não é preciso `[Authorize]`.

## Camadas (Clean Architecture)

```
crm-app/src/
├─ CrmApp.Domain/          Entidades, objetos de valor, regras. Sem dependências externas.
├─ CrmApp.Application/     CQRS: comandos, consultas, handlers, DTOs, validação. Um arquivo por recurso.
├─ CrmApp.Infrastructure/  EF Core (DbContext, configurações, migrations), UoW, repositórios, seed, JWT, hash.
├─ CrmApp.Workers/         Hosted services (BackgroundService). Só enviam comandos via ISender, um escopo por etapa.
└─ CrmApp.Api/             Controllers finos, ProblemDetails, OpenAPI/Scalar/Swagger UI, Program.cs.
```

Dependências: `Api → Application + Infrastructure + Workers`, `Workers → Application`, `Infrastructure → Application`,
`Application → Domain`. Regra de negócio de um job fica num comando do Application (testável e reutilizável); o
worker só agenda, registra log e engole erro por etapa. Options do worker no próprio projeto (`AddWorkers`).

## Domain

- Toda entidade herda `Entity` (`Domain/Common/Entity.cs`): **id string** (até 64), para manter os ids do
  `db.json` (`meta-ads`, `2026-11-01`, `ag01`). Ids novos: `Entity.NewId()` (12 caracteres hex).
- Propriedades com `private set`; construtor privado vazio para o EF; construtor público valida tudo.
- Validação de invariantes com `Guard` (`Required`, `OneOf`, `NotNegative`) → lança `DomainException` (HTTP 400).
- Campos categóricos são **strings**, não enums, para manter o contrato JSON (`"a-vista"`, `"nao-compareceu"`).
  Os valores aceitos ficam em `Domain/Common/Catalogs.cs`.
- Entidades com muitos campos editáveis usam um record `XxxData` + métodos `Update(data)` / `ToData()`
  (ex.: `LeadData`, `AppointmentData`). Isso simplifica o PATCH parcial.
- Horários de negócio usam `DateTimeOffset` em **-03:00** (`Appointment.BusinessOffset`); datas puras usam
  `DateOnly`.

## Application (CQRS sem MediatR)

Arquivo por recurso em `Features/<Recurso>/<Recurso>.cs`, nesta ordem: DTOs → mapeamento (`ToDto`) →
queries → commands → validators → handlers → regras auxiliares (`XxxRules`).

- **Query** (`IQuery<T>`) → handler usa `IReadDbContext.Query<T>()` (AsNoTracking) e devolve DTOs (`record`).
- **Command** (`ICommand<T>`, ou `ICommand` sem retorno → handler devolve `Unit.Value`) → handler usa
  `IUnitOfWork.Repository<T>()` e termina com **um único** `SaveChangesAsync` (uma transação).
- `ISender` (dispatcher próprio) roda os validators FluentValidation antes do handler. Handlers e validators
  são registrados automaticamente por reflexão (`Application/DependencyInjection.cs`); basta criar a classe.
- Handlers e validators são `internal sealed`; DTOs, queries e commands são `public sealed record`.
- **PATCH parcial**: commands de update usam `Optional<T>` (`Application/Common/Optional.cs`), que distingue
  "não enviado" de "enviado como null". Use `campo.Or(valorAtual)` e, no validator, `this.WhenSent(x => x.Campo, r => ...)`.
- Helpers: `unitOfWork.GetRequiredAsync<T>(id)` (404 se não existir) e
  `unitOfWork.EnsureReferenceAsync<T>(id, "campo")` (400 de validação se a FK não existir).
- Validação de catálogos: `.In(Catalogs.X)` / `.InOrNull(Catalogs.X)`.
- Relógio: injete `TimeProvider` e use `clock.GetLocalNow()`.

## Erros (ProblemDetails, `Api/Infrastructure/GlobalExceptionHandler.cs`)

| Exceção | HTTP |
|---|---|
| `ValidationException` (FluentValidation) | 400 com `errors` por campo |
| `DomainException` | 400 "Regra de negócio violada." |
| `UnauthorizedException` | 401 |
| `ForbiddenException` | 403 |
| `NotFoundException` | 404 |
| `ConflictException` | 409 (duplicidade, choque de horário) |

Mensagens em português, voltadas ao usuário final.

## Api (controllers)

- Um controller por recurso, `[ApiController]`, `[Route("api/<colecao>")]`, `[Tags("<Grupo>")]`, construtor
  primário com `ISender sender`. Controllers de um mesmo módulo podem ficar no mesmo arquivo
  (ex.: `AgendaController.cs` tem `StandsController` e `AppointmentsController`).
- Ações só montam a query/command e chamam `sender.Send(...)`. PATCH: `sender.Send(body with { Id = id }, ct)`.
- POST → `CreatedAtAction(nameof(GetById), ...)` (201). DELETE → `NoContent()` (204).
- Filtros via `[FromQuery]`, todos opcionais. Comentários `/// <summary>` viram a documentação do Scalar e do Swagger.

## Infrastructure (EF Core)

- `CrmDbContext` com um `DbSet` por entidade; configurações em `Persistence/Configurations/*Configurations.cs`
  (`IEntityTypeConfiguration<T>`, aplicadas por assembly).
- Convenções globais: `string` → `nvarchar(200)`; `decimal` → `(18,2)`. Exceções na configuração.
- Sempre: `b.ToTable("Plural")`, `b.HasStringKey()`, `HasMaxLength(Keys.IdLength)` nas FKs, **FKs reais**
  com `OnDelete` explícito (`Restrict` para cadastros, `SetNull` para corretor opcional, `Cascade` para filhos),
  índices nos campos de filtro/ordenação e índices únicos onde há regra de unicidade.
- Listas/mapas do JSON viram **tabelas filhas** (`OwnsMany`) quando precisam de FK; listas pequenas de
  primitivos podem ser `PrimitiveCollection` (coluna JSON), como `Appointment.AlertMinutes`.
- Propriedades calculadas da entidade (`EndsAt`) recebem `b.Ignore(...)`.
- Migrations em `Persistence/Migrations`, aplicadas no startup quando `Database:ApplyMigrationsOnStartup=true`
  (Development).

## Integrações externas

- Clientes HTTP com **Refit** em `Infrastructure/Integrations/<Serviço>/` (interfaces + records de resposta),
  registrados com `AddRefitGeneratedClient<T>().ConfigureHttpClient(...)` e base URL nas options da seção.
- O Application só conhece uma abstração própria (ex.: `IGoogleSheetsReader` em `Abstractions/Services`); erros do
  serviço externo viram uma exceção própria com o status HTTP (`GoogleSheetsException`), que o handler traduz em
  mensagem para o usuário.
- Segredos (chaves, tokens) só por configuração/variável de ambiente, nunca no banco nem no git.
- Refit 18 não serializa JSON por reflexão: passe um `JsonSerializerContext` (`[JsonSerializable]` por tipo) em
  `AddRefitGeneratedClient<T>(Context.Default)`. Sem isso a chamada responde 200 e falha ao ler o corpo.
- Para testar sem o Google real: aponte `GoogleSheets:OAuthBaseUrl`/`SheetsBaseUrl` para um servidor falso local.

## Seed (`Persistence/Seed/DbJsonSeeder.cs`)

- Fonte: `crm-web/db.json` (`Seed:DbJsonPath`). Ids e valores iguais aos do arquivo.
- Carga principal (`SeedCore`) só roda com o banco vazio (`Stages` vazio).
- **Módulos novos têm seed próprio**, disparado quando a tabela do módulo está vazia (ex.: `SeedAgenda` quando
  `Stands` está vazio). Assim um banco já existente também recebe os exemplos sem precisar ser recriado.
- As coleções novas no `SeedData` são opcionais (`List<X>? Nome`) para não quebrar um `db.json` antigo.
- **Carga base** (`SeedBaseAsync`, 2026-12-10): `Seed:Base` cria só o que o sistema exige para funcionar (etapas,
  origens, páginas de captação, faixas de renda, tipologias, stands, contadores zerados, e os registros únicos
  `default` de `MetaAdsSettings` e `CaixaSettings`); `Seed:DevUsers` cria os logins `*@mvpcrm.dev` com contas e
  corretores. Mesma regra de tabela vazia. Cadastro novo obrigatório (tabela que o sistema lê sem ter tela para
  criar) ou registro único novo: incluir também na carga base.

## Segurança

- Senhas só como hash PBKDF2-HMAC-SHA256 (600 mil iterações); login compara em tempo constante.
- JWT HS256 com `sub`, `email`, `name`, `role`, `jti`; validade `Jwt:ExpirationMinutes` (480).
- `/users/{id}` só pode ser alterado pelo próprio usuário do token (`ICurrentUser`).
- **Proteções do login e da sessão (2026-12-10)**, em `Api/Infrastructure/SessionSecurity.cs` e
  `Application/Features/Users/LoginThrottle.cs`: rate limiter nativo por IP no login (`CF-Connecting-IP`, política
  `login`), bloqueio por e-mail depois de senhas erradas (`LoginThrottle`, singleton em memória, usa `TimeProvider`),
  carimbo de segurança (`User.SecurityStamp`, claim `sstamp`, conferido no `OnTokenValidated` do JwtBearer) e troca de
  senha obrigatória (`User.MustChangePassword`; middleware `UsePasswordChangeGate` libera só as ações com
  `[AllowWhilePasswordChangePending]`). Login criado por outra pessoa sempre nasce com `RequirePasswordChange()`.
  `TooManyRequestsException` → 429 com `Retry-After`. Nos testes de integração o limite por IP fica em 10000.
