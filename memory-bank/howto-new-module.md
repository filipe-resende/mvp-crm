# Como criar uma tela nova com API e seed

Roteiro seguido na **Agenda** (2026-12-06). Use os arquivos dela como exemplo vivo.

## 1. Entender o modelo

- Abra `crm-web/pages_models/<perfil>/<tela>/code.html`. Separe: layout (classes), dados fixos do `<script>`
  (viram entidades/seed) e interações (viram estado React + chamadas à API).
- Modais relacionados costumam estar em outro modelo (a Agenda usou `corretores/novo_agendamento`).

## 2. Domínio (`crm-app/src/CrmApp.Domain`)

- `Entities/<Recurso>.cs`: entidade herdando `Entity`, `private set`, construtor privado para o EF, construtor
  público validando com `Guard`; record `<Recurso>Data` se houver muitos campos editáveis.
  Exemplo: `Entities/Appointment.cs` (`Stand`, `AppointmentData`, `Appointment`).
- Valores categóricos novos em `Common/Catalogs.cs`.

## 3. Casos de uso (`CrmApp.Application/Features/<Recurso>/<Recurso>.cs`)

- DTO(s) + `ToDto`, queries com filtros opcionais, `Create`/`Update` (com `Optional<T>`)/`Delete` commands,
  validators e handlers. Regras que consultam o banco ficam numa classe `XxxRules`.
  Exemplo: `Features/Agenda/Agenda.cs` (conflito de horário → `ConflictException`).
- Não precisa registrar nada: handlers e validators são descobertos por reflexão.

## 4. Rotas (`CrmApp.Api/Controllers/<Recurso>Controller.cs`)

- `GET` lista (filtros `[FromQuery]`), `GET {id}`, `POST` (201), `PATCH {id}`, `DELETE {id}` (204).
  Exemplo: `Controllers/AgendaController.cs`.

## 5. Banco (`CrmApp.Infrastructure`)

- `DbSet` em `Persistence/CrmDbContext.cs`.
- Configuração em `Persistence/Configurations/<Area>Configurations.cs` (tabela, chave, tamanhos, FKs com
  `OnDelete`, índices). Exemplo: `AgendaConfigurations.cs`.
- Migration (com a API parada):
  `dotnet ef migrations add <Nome> -p src/CrmApp.Infrastructure -s src/CrmApp.Api -o Persistence/Migrations`.
  Revise o `Up` gerado.

## 6. Seed

- Adicione as coleções ao `crm-web/db.json` **antes de `$schema`**, com ids legíveis e referências a dados que
  já existem (leads, brokers). Datas em `-03:00`, perto de "hoje", para a tela não abrir vazia.
- No `DbJsonSeeder`: coleções opcionais no `SeedData` (`List<X>? Nome`), records `XSeed` e um método
  `SeedX(data)` chamado quando a tabela do módulo estiver vazia (veja `SeedAgenda`).
- Ao subir a API em Development, a migration e o seed são aplicados sozinhos.

## 7. Front (`crm-web/src`)

1. `types/<recurso>.ts` — contrato da API.
2. `services/<recurso>.service.ts` — funções com `apiGet/apiPost/...`.
3. `utils/<recurso>.ts` — funções puras (datas, rótulos, validação).
4. `components/<recurso>/` — partes da tela + `<recurso>-styles.ts`.
5. `pages/<rota>/index.tsx` — estado, carregamento, filtros, modais.
6. Rota em `App.tsx` e `to` no item do `NAV_ITEMS` (`components/layout/app-layout.tsx`).

## 8. Verificação e documentação

- API: subir e testar com o Scalar ou PowerShell (`Invoke-RestMethod` com o token do login): lista, criar,
  PATCH, DELETE e os erros 400/404/409.
- Front: `pnpm typecheck` e `pnpm lint`; abrir a tela no navegador.
- Atualizar as rotas em `crm-app/README.md` e `crm-web/README.md`, e `memory-bank/progress.md` /
  `activeContext.md`.
