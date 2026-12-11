# Tech Context

## Stack

| Camada | Tecnologia |
|---|---|
| Front | React 19, React Router 8, Vite 8, TypeScript 6 (strict), Tailwind CSS v4 (`@tailwindcss/vite`, `@tailwindcss/forms`), ESLint 10, pnpm 10 |
| API | .NET 10 (ASP.NET Core, controllers), EF Core 10 + SQL Server, FluentValidation 12, Refit 18 (HTTP externo), JWT Bearer, OpenAPI + Scalar + Swagger UI (Swashbuckle.AspNetCore.SwaggerUI) |
| Banco | SQL Server 2022 Developer em Docker (`crm-app/docker-compose.yml`), banco `CrmApp` |
| Ferramentas | `dotnet-ef` 10 (tool local em `crm-app/dotnet-tools.json`), Docker Desktop (Windows + WSL2) |

Ambiente de desenvolvimento: Windows 10, PowerShell/Git Bash, Visual Studio e VS Code, DBeaver para o banco.

## Como rodar

```powershell
# 1. Banco
cd crm-app
Copy-Item .env.example .env      # senha do sa e porta (o .env não é versionado)
docker compose up -d             # aguarde "healthy"

# 2. API (aplica migrations e seed sozinha em Development)
dotnet tool restore
dotnet run --project src/CrmApp.Api --launch-profile http   # ou, no crm-web: pnpm api

# 3. Front (outro terminal)
cd crm-web
pnpm install
pnpm start                       # só o Vite; não sobe a API
```

| Serviço | Endereço |
|---|---|
| Front (Vite) | http://localhost:5173 (proxy `/api` → 5217) |
| API | http://localhost:5217/api |
| Docs da API (Scalar) | http://localhost:5217/scalar/v1 |
| Docs da API (Swagger UI) | http://localhost:5217/swagger |
| SQL Server | `localhost,1433` |

### Tudo no Docker (desde 2026-12-10)

`docker compose up -d --build` na **raiz** (`docker-compose.yml` da raiz, projeto `mvp-crm`; o de `crm-app/` continua
sendo só o SQL Server para rodar a API fora do Docker). Serviços: `sqlserver`, `api` (`crm-app/Dockerfile`, porta
interna 8080, Development) e `web` (`crm-web/Dockerfile`: build do Vite servido por nginx, que encaminha `/api` para a
API; `crm-web/nginx.conf`). Mesmas portas do desenvolvimento (5173, 5217, 1433): não suba junto com o compose de
`crm-app` nem com a API local. O build da API usa o contexto adicional `seed` = `crm-web/` só para copiar o `db.json`.
Banco sem dados de exemplo: carga base + logins de teste (`Seed__Base`, `Seed__DevUsers`; ver `systemPatterns.md`).
O build de produção do front não mostra a lista de logins de teste na tela de login (só `pnpm dev`).

### Publicação (desde 2026-12-10)

VM Linux Ubuntu 24.04 x86 de qualquer provedor (Hostinger KVM 1/2 ou Hetzner CX22/CX32) com `docker-compose.prod.yml` na raiz: SQL Server **Express** (o Developer
não vale para produção), API em `Production`, front no nginx e **Caddy** no 443 com o certificado de origem da
Cloudflare (SSL "Full (strict)"; `auto_https off`). A Cloudflare (plano Free, nuvem laranja) fica na frente; só o 443
fica publicado, restrito aos IPs da Cloudflare **dentro da VM** (2026-12-11): porta publicada pelo Docker ignora o `ufw`, então
`deploy/cloudflare-firewall.sh` cria a chain `MVP-CF` ligada no `DOCKER-USER` e no `INPUT` (IPv4 e IPv6), instalada
pelo `setup-vm.sh` como serviço systemd + timer diário. O firewall do painel do provedor fica opcional.
Segredos no `.env` da raiz da VM (`deploy/.env.example`); certificado em `deploy/certs/`, chave do Google em
`deploy/secrets/` (ambos no `.gitignore`). Scripts: `deploy/setup-vm.sh` (uma vez), `deploy/deploy.sh` (git pull +
build), `deploy/backup.sh` (cron 03:00, 7 dias em `/opt/mvp-crm-backups`). Código chega à VM por deploy key do GitHub.
**Releases (2026-12-10, opção escolhida pelo usuário)**: tag `v*` (ou Run workflow) → `.github/workflows/deploy.yml` →
SSH com chave restrita (`command="bash .../deploy/ci-deploy.sh",restrict`, criada por `deploy/setup-ci-key.sh`) →
`deploy.sh <ref>` faz checkout desanexado da tag/branch, build e up. Secrets: `DEPLOY_HOST`, `DEPLOY_KNOWN_HOSTS`,
`DEPLOY_SSH_KEY`. Scripts sempre via `bash` (commits do Windows perdem o +x).
- **Armadilha**: Python no Windows grava CRLF ao editar texto; os arquivos do repositório são LF (use
  `newline=''`/binário). Scripts `.sh` com CRLF quebram no Linux (`.gitattributes` força LF neles).

- O SDK/runtime .NET local deve estar em 10.0.16 ou mais (CVE-2026-128145); as imagens Docker já vêm atualizadas.

## Credenciais de desenvolvimento

Não copie senhas para este documento; veja onde elas ficam:

- **Login no app**: usuário de demonstração descrito em `crm-web/README.md` (seção "API e login"); é o único
  usuário do seed (`users` no `db.json`).
- **Banco**: usuário `sa`; a senha é a de `MSSQL_SA_PASSWORD` no `crm-app/.env` (modelo em `.env.example`).
  A connection string fica em `appsettings.json` e `appsettings.Development.json`; mudou a senha ou a porta no
  `.env`, mude lá também. Em produção, usar as variáveis de ambiente `ConnectionStrings__CrmDatabase` e
  `Jwt__SigningKey`.
- **DBeaver**: host `127.0.0.1`, porta `1433`, banco `CrmApp`, SQL Server Authentication com o `sa`, e nas
  driver properties `encrypt=false` e `trustServerCertificate=true` (sem isso a conexão fica "conectando" para
  sempre).

- **Google Sheets (planilha do Meta Ads)**: a chave JSON da service account fica fora do repositório; aponte
  `GoogleSheets__CredentialsPath` para o arquivo (variável de ambiente) antes de subir a API. Sem ela a API sobe e o
  "Testar Conexão" avisa que a chave não está instalada.

## Comandos úteis

```powershell
# Front
pnpm typecheck; pnpm lint; pnpm test; pnpm build

# Testes da API (em crm-app; sem SQL Server: EF Core InMemory)
dotnet test CrmApp.slnx

# Nova migration (em crm-app)
dotnet ef migrations add <Nome> -p src/CrmApp.Infrastructure -s src/CrmApp.Api -o Persistence/Migrations

# Recomeçar o banco do zero (a API recria e refaz o seed ao subir)
docker compose down -v
```

## Armadilhas conhecidas

- Se a API estiver rodando (Visual Studio ou `dotnet run`), `dotnet build`/`ef migrations` falham ao copiar DLLs
  (arquivo em uso). Pare a API antes.
- Porta 5217 ocupada impede a API de subir ("address already in use"): já existe outra instância rodando.
- A porta 1433 é exposta pelo Docker Desktop e também pelo `wslrelay` (WSL); ambos chegam ao mesmo container.
- `launchSettings.json` tem só os perfis `http` e `https`; o antigo perfil `docker` foi removido (a connection
  string do container agora vive nos appsettings).
