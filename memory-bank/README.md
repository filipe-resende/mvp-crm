# Memory Bank — MVP CRM J. Paiva Imob

Base de conhecimento do projeto. Serve para qualquer pessoa (ou agente de IA) entender o produto, a arquitetura e
os padrões **antes** de mexer no código, sem precisar redescobrir tudo.

## Arquivos

| Arquivo | Conteúdo | Quando ler |
|---|---|---|
| [projectbrief.md](projectbrief.md) | O que é o produto, objetivos, módulos do repositório, perfis de usuário | Primeiro contato |
| [productContext.md](productContext.md) | Telas, fluxos e regras de negócio (pipeline, roleta, agenda...) | Antes de mexer em uma funcionalidade |
| [leadDistributionRules.md](leadDistributionRules.md) | Regras da roleta, ofertas, corretor ocupado e histórico de "Lead Recebido" | Antes de mexer em distribuição de leads |
| [techContext.md](techContext.md) | Stack, versões, como rodar, portas, banco, credenciais de dev | Para subir o ambiente |
| [systemPatterns.md](systemPatterns.md) | Arquitetura e padrões da API .NET (Clean Architecture, CQRS, UoW, EF, seed) | Antes de criar/alterar rotas |
| [frontendPatterns.md](frontendPatterns.md) | Padrões do React (pastas, serviços, estilos, componentes, estados) | Antes de criar/alterar telas |
| [howto-new-module.md](howto-new-module.md) | Passo a passo para criar uma tela nova com API e seed (modelo: Agenda) | Ao implementar uma tela nova |
| [progress.md](progress.md) | O que está pronto, o que falta, pendências conhecidas | Para planejar o próximo passo |
| [activeContext.md](activeContext.md) | Foco atual e decisões recentes (com data) | No início de cada sessão |

## Como manter

- Atualize `activeContext.md` e `progress.md` ao terminar cada entrega (com a data, formato aaaa-mm-dd).
- Mudou um padrão? Atualize `systemPatterns.md` / `frontendPatterns.md` no mesmo commit.
- Registre **decisões e o porquê**; o que o código já mostra sozinho não precisa ser copiado aqui.
- Os READMEs de cada módulo (`crm-app/README.md`, `crm-web/README.md`) continuam sendo a referência de rotas e
  comandos; o memory bank resume e aponta para eles.
