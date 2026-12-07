# Active Context

## Foco atual (2026-12-06)

Implementar as telas da gerência que estão no menu como "Em breve", uma por vez, sempre com API, migration e
seed (roteiro em `howto-new-module.md`). Já foram feitas a **Agenda**, a **Geração de Demanda** e os **Lançamentos**;
e a listagem de **Propostas Comerciais**; restam Armazenamento e o montador de propostas.

## Decisões recentes

- **2026-12-06 — `pnpm start` sobe só o Vite.** A API roda à parte (`pnpm api` ou `dotnet run`), para não
  acoplar o front ao SDK .NET.
- **2026-12-06 — Connection string do Docker nos appsettings.** Saiu do perfil `docker` do `launchSettings.json`
  (perfil removido) e foi para `appsettings.json` e `appsettings.Development.json`. Em produção deve vir de
  variável de ambiente.
- **2026-12-06 — Menu lateral espelha o modelo do dashboard da gerência**, com itens "Em breve" para telas
  ainda não feitas.
- **2026-12-06 — Agenda:**
  - Tabelas `Stands` e `Appointments`; o lead é obrigatório e o nome/telefone vêm por join (não duplicados).
  - Corretor padrão = corretor do lead; choque de horário do mesmo corretor → 409; janela 07h–22h → 400.
  - Cor do cartão por **tipo** do compromisso; status mostrado por ícone/selo.
  - Alertas sonoros são só armazenados (`AlertMinutes` como coluna JSON); o disparo fica para depois.
  - O seed ganhou carga por módulo (`SeedAgenda`), para um banco existente receber os exemplos sem ser
    recriado. Esse é o padrão para os próximos módulos.
- **2026-12-06 — Memory bank criado** em `memory-bank/` na raiz.
- **2026-12-07 — Modal Novo Agendamento** alinhado classe a classe ao modelo `corretores/novo_agendamento`;
  o campo extra "Corretor Responsável" foi mantido para a gerência.
- **2026-12-07 — Retornos Pendentes:** o ícone de calendário do perfil abre um popover
  (`components/agenda/pending-returns-popover.tsx`). A fonte são os agendamentos `kind=retorno` em aberto (e não
  a `dailyQueue`, que não tem horário nem telefone em todas as tarefas). A API ganhou os filtros `kind` e
  `pending` em `GET /appointments`. Os exemplos `ag18`–`ag24` foram adicionados ao `db.json` e inseridos
  direto no banco de dev existente (o seed da agenda só roda com `Stands` vazio).
- **2026-12-07 — Geração de Demanda:** tabela `Goals` (`Month`, `Scope`, `UserId`, metas) com índice único
  (Month, Scope, UserId) sem filtro, para o NULL da meta da equipe também valer. Rotas `/goals` (PUT por mês,
  upsert) e `/demandMetrics` (calculado do `leadHistory`). Seed `SeedGoals` roda com `Goals` vazia. Tokens
  `--color-dark-*` adicionados ao `index.css` (só os usados pelo bloco escuro "Meta da Equipe").
- **2026-12-07 — axios:** o front passou a usar axios em todas as requests (`services/api.ts`: instância `http`
  com interceptors de token, 401 e `ApiError`). Os helpers `apiGet/...` foram mantidos sobre o axios, então os
  services não mudaram de assinatura; query strings viraram `params`. O login também usa o cliente.

- **2026-12-07 — Alias `@/`** para `src/` em todos os imports do front (ver `frontendPatterns.md`).
- **2026-12-07 — Lançamentos:**
  - Tabelas `Launches` e `LaunchUnits` (FK com cascata); rotas `/launches` e `/launchUnits`. O resumo do espelho
    (`units`: total, disponíveis, reservadas, vendidas) é calculado por consulta agrupada, não fica gravado.
  - Nome do lançamento único (409); código da unidade único por lançamento (409).
  - O modal do modelo não tem UF, vagas nem destaque, mas o cartão mostra os três: foram acrescentados ao modal
    (UF na linha de cidade; vagas + checkbox "Destaque" numa linha própria). O mesmo modal edita (lápis).
  - O % de obra (campo do modal) aparece no selo de status do cartão em "Em Construção" e "Fase Final".
  - "Ver unidades & espelho" não tem modelo: virou um modal simples (status por unidade, incluir, excluir).
  - `DialogShell` ganhou `size="lg"` (max-w-2xl, rounded-2xl, como o modal do modelo). Token
    `--color-dark-surface` adicionado ao `index.css` (sobreposição da capa).
  - Seed `SeedLaunches` roda com `Launches` vazia: os 3 empreendimentos do modelo e 11 unidades.

- **2026-12-07 — Swagger UI em Development** (`/swagger`): só o pacote `Swashbuckle.AspNetCore.SwaggerUI`, lendo o
  `/openapi/v1.json` já gerado pelo `Microsoft.AspNetCore.OpenApi` (não trocamos o gerador; o Scalar continua).
  `UseSwaggerUI` fica dentro do `IsDevelopment()` e antes de `UseAuthentication`, senão a política de fallback
  exigiria token para abrir a página.

- **2026-12-07 — Propostas Comerciais:**
  - Tabela `Proposals`; rotas `/proposals`. Empreendimento = `LaunchId` **ou** `DevelopmentName` livre; cliente =
    `LeadId` **ou** `ClientName`/`ClientPhone` livres. Com vínculo o texto livre não é gravado: a API resolve o nome
    pelo lançamento/lead (mesma ideia da Agenda). O seed usa empreendimentos do modelo que não são lançamentos
    cadastrados, por isso o texto livre existe.
  - FKs: lead em cascata (como na Agenda); lançamento e corretor com `Restrict`. Excluir lançamento com propostas
    → 409 na API (checado antes de ir ao banco).
  - Status `rascunho|enviada|aceita|recusada` (o modelo só mostra "enviada"); o seed tem um de cada para exibir os
    selos. Corretor sem lead → obrigatório; com lead → padrão é o corretor do lead.
  - O olho abre um modal de detalhes (sem modelo) com troca de status e a ficha do lead; "Ver Ficha do Lead" abre o
    mesmo modal. "Parâmetros Caixa" segue "Em breve" (é da etapa 2 do montador).
- **2026-12-07 — Montador de propostas, etapa 1** (decidido com o usuário: o botão "Gerar Nova Proposta" abre o
  montador; o modelo `corretores/propostas_comerciais_...` é só o estado vazio da listagem):
  - Rotas `/propostas-comerciais/nova` e `/propostas-comerciais/:id/editar` (o lápis do cartão edita no montador).
  - Migration `ProposalMontadorFields` (escrita à mão para converter dados): `UnitDescription` ("unidade ·
    tipologia") virou `Unit` + `Typology`, entrou `ParkingSpaces`, e o texto `Bonus` virou o booleano `ItbiBonus`,
    aceito só com `table = caixa` (regra do modelo). O cartão monta "unidade · tipologia" e o texto fixo
    "ITBI + Registro bonificados".
  - Extras da gerência no montador: "Lead Vinculado" (preenche nome/telefone, somente leitura, e sugere o corretor
    do lead) e "Corretor Responsável". O empreendimento é texto com sugestões dos lançamentos; se o nome bater com
    um lançamento, grava `launchId`.
  - Valores como no modelo: valor de tabela + desconto → valor final (máscara de centavos, sem "R$").
  - "Salvar Proposta" (topo) = rascunho, ou mantém o status ao editar; "Salvar e Gerar Proposta" (rodapé) = enviada.
    Ao salvar, volta à listagem com a mensagem de sucesso no `state` da navegação.
  - Ficam para a etapa 2: regra de amortização, enquadramento Caixa/MCMV, sinais (até 3), entrada em até 84x,
    parcela pós-chave, cenários (até 3), imagens, prévia em PDF e Parâmetros Caixa (Gerente).
  - O nome do corretor aparece sem o sufixo "(CRECI ...)" (`brokerDisplayName`), como no modelo.

## Próximos passos

1. Testar a Agenda no navegador (grade semanal, lista mensal, criar, mudar status, excluir).
2. Testar Geração de Demanda, Lançamentos, Propostas e o montador no navegador; depois a etapa 2 do montador
   (definir com o usuário as regras de cálculo Caixa/Direta/Especial) ou Armazenamento.
3. Separar menu/rotas por perfil antes de começar as telas do corretor.
4. Corrigir as pendências de documentação listadas em `progress.md`.
