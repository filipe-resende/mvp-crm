# Project Brief

## Produto

CRM imobiliário (MVP) da **J. Paiva Imob**. Nome exibido na interface: **"MVP CRM"** (desde 2026-12-08; antes
"JPAIVA IMOB" / "JPAIVA CRM", que ainda aparecem nos modelos de `pages_models`). Centraliza o funil de vendas de
imóveis na planta: captação de leads (Meta Ads, site, indicações, importação de planilhas), distribuição entre
corretores, acompanhamento por etapas, agenda de visitas nos stands e indicadores para a gerência.

Idioma de tudo (interface, mensagens de erro da API, documentação, commits): **português do Brasil**.
Fuso de negócio: **Brasília, UTC-03:00 fixo** (sem horário de verão).

## Perfis de usuário

- **Gerência / Diretoria** (`gerente`, `diretor`, `superadmin`): visão consolidada da equipe, relatórios,
  configurações, equipe, roleta. É o perfil implementado hoje.
- **Corretor** (`corretor`): visão do próprio funil, agenda, propostas. **Ainda não implementado** — existem só os
  modelos HTML em `crm-web/pages_models/corretores`.

Hoje o front não diferencia perfil: o `role` vem no login, mas menu e rotas são os mesmos para todos.

## Repositório (`C:\workspace\mvp-crm`, um único git)

| Pasta | O que é |
|---|---|
| `crm-web/` | Front-end React + Vite + TypeScript + Tailwind v4. Também guarda o `db.json` (seed do banco) e os modelos HTML das telas (`pages_models/`). |
| `crm-app/` | API REST .NET 10 (Clean Architecture + CQRS + EF Core + SQL Server) e `docker-compose.yml` do SQL Server. |
| `crm-api/` | Vazio (só README). Reservado; não usar. |
| `memory-bank/` | Esta base de conhecimento. |

## Origem do projeto

1. As telas nasceram de modelos HTML estáticos (gerados em ferramenta de design) em `crm-web/pages_models/`,
   organizados por perfil (`gerencia/`, `corretores/`). Cada tela React reproduz o seu modelo.
2. O front foi feito primeiro contra uma API falsa (`json-server` servindo `db.json`).
3. A API .NET foi construída copiando os **mesmos nomes de coleção/rota e a mesma semântica de PATCH** do
   json-server, para o front migrar quase sem mudanças. O `db.json` virou a carga inicial (seed) do banco.
