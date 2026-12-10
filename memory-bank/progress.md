# Progress

Atualizado em 2026-12-07.

## Telas da gerência

| Tela | Rota | Modelo (`pages_models/gerencia/...`) | Situação |
|---|---|---|---|
| Login | `/login` | `login_jpaiva_imob` | Pronta |
| Pipeline (kanban) | `/pipeline` | `pipeline_...` | Pronta |
| Dashboard — Visão geral | `/dashboard/visao-geral` | `dashboard_...` | Pronta |
| Dashboard — Meu funil | `/dashboard/meu-funil` | `meu_funil_...` | Pronta |
| Dashboard — Performance do dia | `/dashboard/performance-do-dia` | `performance_do_dia_...` | Pronta |
| Dashboard — Painel do gerente | `/dashboard/painel-do-gerente` | `painel_do_gerente_...` | Pronta |
| Cadastro de lead | `/leads/novo` | `cadastro_completo_de_lead_...` | Pronta |
| Importar leads | `/importar` | `importar_...` | Pronta (backend só registra a solicitação) |
| Relatórios gerenciais | `/relatorios/gerenciais` | `relat_rios_intelig_ncia_comercial_...` | Pronta |
| Relatórios clássicos | `/relatorios/classicos` | `relat_rios_comerciais_cl_ssicos_...` | Pronta |
| Equipe + modal Adicionar membro | `/equipe` | `equipe_de_corretores_...`, `adicionar_membro_manual_...` | Pronta |
| Configurações — Geral | `/configuracoes/geral` | `configura_es_do_sistema_...` | Pronta |
| Configurações — Origens | `/configuracoes/origens` | `configura_es_origens_de_leads_...` | Pronta |
| **Agenda (stands e visitas)** | `/agenda` | `agenda_comercial_stands_visitas_...` | **Pronta (2026-12-06)**, com API, migration `AddAgenda` e seed |
| Retornos Pendentes (popover do ícone de calendário) | — | `corretores/retornos_pendentes_agenda_r_pida_...` | **Pronto (2026-12-07)** |
| Roleta do Dia (modal) | botão "Roleta do Dia" do Pipeline | `roleta_do_dia_...` | **Pronto (2026-12-07)**: data, "Roleta Ativa" (`isActive`, migration `RouletteDayIsActive`), busca, ordem, salvar e distribuir o pool. A seção de Configurações › Geral continua editando a mesma roleta |
| **Geração de Demanda** | `/geracao-demanda` | `gera_o_de_demanda_calculadora_de_metas_...` | **Pronta (2026-12-07)**, com API, migration `AddGoals` e seed |
| **Lançamentos** + espelho de vendas | `/lancamentos` | `lan_amentos_...` | **Pronta (2026-12-07)**, com API, migration `AddLaunches` e seed |
| Novo/Editar Lançamento (modal) | — | `novo_lan_amento_...` | **Pronto (2026-12-07)** |
| **Propostas Comerciais** (listagem + estado vazio + Parâmetros Caixa) | `/propostas-comerciais` | `proposta_comercial`, `corretores/propostas_comerciais_...` | **Pronta (2026-12-07)**, com API, migrations `AddProposals`/`ProposalMontadorFields`/`ProposalSimulation` e seed |
| **Montador de propostas** (completo) | `/propostas-comerciais/nova`, `/:id/editar` | `corretores/montador_de_propostas_...` | **Pronto (2026-12-07)**: dados, valores, ITBI, tabela, simulação Caixa/Direta/Especial, sinais, 84x, pós-chave, cenários, imagens e prévia em PDF |

| **Armazenamento de leads** (visão planilha) | `/armazenamento` | `corretores/armazenamento_de_leads_vis_o_planilha_...` | **Pronta (2026-12-08)**, só front (usa `/leads` e os cadastros; sem migration) |

Todos os itens do menu da gerência têm tela.

## Telas do corretor (`pages_models/corretores`)

Nenhuma implementada: dashboard, meu pipeline, armazenamento de leads (planilha), propostas comerciais,
montador de propostas, agenda, novo agendamento, retornos pendentes, alerta de retorno, geração de demanda,
relatórios, configurações, criar lead. Antes disso é preciso **separar menu e rotas por perfil** (`role`).

## API

Pronta para todas as telas acima. Falta backend para: montador de propostas (cálculos Caixa/Direta/Especial, parâmetros Caixa),
processamento de importação por arquivo/texto, integração WhatsApp, disparo dos alertas da agenda.
Feito: sincronização da planilha do Meta Ads, distribuição automática pela roleta e devolução em 6 dias sem agendamento
(`CrmApp.Workers`).

## Pendências conhecidas

- `README.md` da raiz ainda descreve o json-server como API e o `crm-app` como "aplicação complementar".
- `crm-web/README.md` ainda cita o json-server nas rotas `/pipeline` e `/importar`.
- Pacote `concurrently` ficou sem uso no `crm-web/package.json`.
- Só existe um usuário de login no seed; não há cadastro de `users` pela API.
- Erros da API chegam ao front só com o status (sem a mensagem do ProblemDetails).
- Testes (desde 2026-12-10): `crm-app/tests` (unidade + integração de ponta a ponta com a API em memória) e Vitest no
  `crm-web`. Ainda não rodam em CI (não há pipeline) e cobrem só os fluxos novos (6 dias, filtros, escala); o resto
  das telas e features segue sem teste.
- Duas instâncias da API sincronizam ao mesmo tempo (o índice único de `externalId` evita duplicar, mas uma falha):
  usar `LeadAutomation:Enabled=false` nas extras. A distribuição manual do front concorre com a automática no
  `nextIndex` da roleta.
