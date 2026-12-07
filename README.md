# MVP CRM

Repositório do MVP de CRM imobiliário da J. Paiva Imob. A aplicação web concentra
as telas e os fluxos atuais; por enquanto, os dados são servidos por uma API mock
local usando `json-server`.

## Módulos

- [`crm-web`](crm-web/README.md): aplicação React com Vite, telas do CRM e API mock.
- [`crm-api`](crm-api/README.md): diretório reservado para a API do produto.
- [`crm-app`](crm-app/README.md): diretório reservado para uma aplicação complementar.
- [`memory-bank`](memory-bank/README.md): base de conhecimento do projeto (produto, padrões, progresso).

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
