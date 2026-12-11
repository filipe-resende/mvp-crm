# MVP CRM

Repositório do MVP de CRM imobiliário da J. Paiva Imob. A aplicação web concentra
as telas e os fluxos atuais; por enquanto, os dados são servidos por uma API mock
local usando `json-server`.

## Módulos

- [`crm-web`](crm-web/README.md): aplicação React com Vite, telas do CRM e API mock.
- [`crm-api`](crm-api/README.md): diretório reservado para a API do produto.
- [`crm-app`](crm-app/README.md): diretório reservado para uma aplicação complementar.
- [`memory-bank`](memory-bank/README.md): base de conhecimento do projeto (produto, padrões, progresso).

## Executar tudo no Docker

Requisito: Docker Desktop. Na raiz do repositório:

```powershell
docker compose up -d --build
```

Sobe o SQL Server, a API (.NET) e o front (nginx). Front em http://localhost:5173, API em http://localhost:5217/api
(Swagger em `/swagger`), banco em `localhost,1433`. Portas e senha do `sa` podem ser trocadas num `.env` na raiz
(`WEB_PORT`, `API_PORT`, `MSSQL_PORT`, `MSSQL_SA_PASSWORD`).

O banco começa **sem dados de exemplo**: a API aplica as migrations e a carga base (etapas, origens, tipologias,
faixas de renda, stands, configurações do Meta Ads e Parâmetros Caixa) e cria os logins de teste
(`regional@`, `gerente@`, `gerente2@`, `corretor@` e `corretor2@mvpcrm.dev`, senha `demo1234`). Para recomeçar do
zero: `docker compose down -v`.

## Publicar numa VM

`docker-compose.prod.yml` + pasta [`deploy`](deploy/README.md): VM Linux (ex.: Hetzner) com SQL Server Express, API,
front e Caddy, atrás do proxy gratuito da Cloudflare. Passo a passo, backup e comandos no
[`deploy/README.md`](deploy/README.md).

## Executar a aplicação web

Requisitos: Node.js e pnpm. Na pasta `crm-web`, instale as dependências e inicie
a aplicação com a API mock:

```powershell
cd crm-web
pnpm install
pnpm start
```

O comando inicia o Vite e o `json-server`; consulte o
[`README do crm-web`](crm-web/README.md) para detalhes de rotas, dados e outros
comandos.
