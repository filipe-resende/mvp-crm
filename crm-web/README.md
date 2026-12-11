# CRM Web

Aplicação React com Vite. O padrão do projeto é TypeScript em modo estrito para
todo o código da aplicação.

## Comandos

- `pnpm install`: instalar dependências.
- `pnpm dev`: iniciar o servidor de desenvolvimento.
- `pnpm lint`: executar o ESLint.
- `pnpm typecheck`: verificar os tipos TypeScript.
- `pnpm build`: verificar os tipos e gerar a build de produção.
- `pnpm test`: rodar os testes (Vitest); `pnpm test:watch` deixa rodando enquanto edita.

## Dashboard e Relatórios abertos

Todo mundo vê os números e os leads de todas as equipes (competitividade). Os filtros "Equipe" (lista de `/teams`) e
"Corretor" (`TeamBrokerFilter`) aparecem para todos os cargos; o corretor começa filtrado nele mesmo ("Meu Funil",
"Minha Performance", relatório clássico dele) e pode trocar para um colega, outra equipe ou todos. O Painel do Gerente
e os Relatórios Gerenciais continuam só da gerência.

## Testes

Vitest + Testing Library num navegador simulado (jsdom), com a configuração em `vitest.config.ts` (mesmos plugins e
alias `@/` do Vite) e o preparo em `src/test/setup.ts`. Os testes ficam ao lado do código (`*.test.ts(x)`);
`src/test/factories.ts` tem dados de exemplo (corretores de duas equipes, lead do histórico, turno).

- Funções puras: `utils/team-filter`, `utils/agenda` (datas e turnos), `utils/reports` (todos os cálculos e CSVs dos
  Relatórios) e os cálculos das abas do Dashboard (`dashboard-metrics`, `funnel-metrics`, `manager-metrics`,
  `performance-metrics`, `dashboard-format`).
- Componentes: `TeamBrokerFilter` e o modal `ScheduleShiftDialog` (campos, envio, validação, erro 409 da API).
- Telas do Dashboard (`pages/dashboard/dashboard-pages.test.tsx`: abas por cargo, erro e nova tentativa, período,
  filtros de equipe e corretor nas 4 abas, inclusive o corretor vendo as outras equipes) e dos Relatórios (`pages/relatorios/reports-pages.test.tsx`: períodos,
  personalizado, filtros de equipe, corretor e origem, visão do corretor, seções, lista de leads e exportação CSV).
- Tela: `pages/agenda` de ponta a ponta no navegador simulado (botão → modal → turno na grade → detalhes), com só a
  camada de serviços (`@/services/...`) simulada por `vi.mock`.

## API e login

Os dados vêm da API .NET em [`crm-app`](../crm-app/README.md). `pnpm start` sobe só o Vite;
suba a API à parte com `pnpm api` (ou `dotnet run` no `crm-app`), em outro terminal. A API requer o .NET SDK 10
e o SQL Server do `crm-app/docker-compose.yml`. O Vite encaminha as
chamadas `/api` para a API em `http://localhost:5217`.

- O login (`POST /api/auth/login`) devolve um token JWT, guardado na sessão (`sessionStorage`)
  e enviado como `Authorization: Bearer` em todas as chamadas. As requests usam **axios** (instância `http` com interceptors em `src/services/api.ts`).
- Token expirado ou inválido (HTTP 401) encerra a sessão e volta para `/login`.
- Login com senha definida por outra pessoa (`user.mustChangePassword`) só abre `/trocar-senha` até a troca; a API
  também bloqueia as outras rotas (403 `password-change-required`, que o cliente HTTP redireciona para lá). A troca
  devolve um token novo, que substitui o da sessão (o antigo deixa de valer), inclusive em Configurações.
- Tentativas de login demais (HTTP 429) mostram a mensagem da API na tela de login.
- A senha nunca é armazenada: a API guarda só o hash (PBKDF2) e compara o hash no login.

Credenciais de demonstração (senha `demo1234`): `corretor@jpaivaimob.com.br` (João Paiva, diretor),
`regional@mvpcrm.dev` (Gerente Regional), `gerente@mvpcrm.dev` e `gerente2@mvpcrm.dev` (gerentes de equipes
diferentes) e `corretor@mvpcrm.dev` (corretor da equipe da Laura).

Em `pnpm dev` a tela de login mostra esses logins como anotação (clicar preenche o formulário); o build de produção
não inclui a lista.

Na tela Equipe, o cartão de cada corretor mostra o gerente responsável. O corretor só consulta a Equipe (sem
cadastrar membros nem convites). Uma sessão sem `access` (cargo) é descartada e pede novo login.

Quem vê todas as equipes (gerente regional, diretor, superadmin) vê sempre os dados de todas (não há seletor de
equipe no menu). Ele monta a **Roleta Geral** (corretores de qualquer equipe) e escolhe a equipe no próprio formulário
da planilha do Meta Ads e do cadastro de corretor (`components/team/team-select.tsx`, que envia `managerId`). A sessão
guarda o `access` devolvido pelo login.

O `db.json` deixou de ser servido pelo json-server: agora ele é a carga inicial (seed) do banco da API.

## Rotas

- `/login`: tela de login.
- `/pipeline`: kanban de leads (exige login). Mover e excluir leads persiste
  as alterações no `db.json` via json-server.
- `/dashboard`: abas do dashboard (exige login); redireciona para `/dashboard/visao-geral`.
  - `/dashboard/visao-geral`: KPIs, funil de conversão e origem dos leads, a partir
    da coleção `dashboardDaily` do `db.json`.
  - `/dashboard/meu-funil`: funil de 6 camadas com filtro por corretor, a partir de
    `dashboardDaily` (equipe) e `brokerDaily` (por corretor).
  - `/dashboard/performance-do-dia`: fila de trabalho do dia (tarefas, visitas e leads
    novos), KPIs e escala de plantão, a partir de `dailyQueue`, `interactions`, `sales`
    e `dutySchedule`. "Minha Performance" mostra a fila do gestor (itens sem corretor).
  - `/dashboard/painel-do-gerente`: VGV (ticket médio fixo de R$ 600.000), ranking por
    corretor, funil comparativo A/B, qualidade dos leads, velocidade do funil e alertas.
    Usa `dashboardDaily`/`brokerDaily` e a base histórica `leadHistory` (900 leads com
    os marcos de contato, agendamento, visita, negociação e venda).
  - O período é compartilhado entre as abas; "Exportar Mês" baixa um CSV.
- `/importar`: envio de planilha (.xlsx/.csv, até 10 MB), texto do WhatsApp e
  sincronização do Meta Ads. A leitura, a normalização e a anti-duplicidade ficam no
  backend; na API mock cada envio só registra uma solicitação em `leadImports`
  (exibida em "Importações Recentes").
- `/leads/novo`: cadastro completo de lead (botão "Criar Lead" do menu). Valida nome,
  telefone e origem, avisa em tempo real se o telefone já existe em `leads` e, ao salvar,
  incrementa o `total` da etapa e o `leadCount` da origem.
- `/configuracoes`: configurações do sistema (abre em `geral`). "Atualizar Dados"
  recarrega a aba ativa.
  - `/configuracoes/geral`: perfil do gerente (`users`), troca de senha, contas
    (`accounts`: aprovar/reprovar/redefinir senha), convites (`inviteCodes`), Roleta do Dia
    (`rouletteDays`, uma por data; "Distribuir" faz round-robin dos leads em Encaminhar sem
    corretor de Meta ADS/Lead MVP/Site) e integração Meta Ads (`metaAdsSettings`, objeto
    único). Conexões WhatsApp/Facebook e App Secret dependem do backend.
  - `/configuracoes/origens`: unifica as variantes legadas (`originVariants`) e permite
    redirecionar origens oficiais; os leads movidos recebem `Origem anterior: X` em `notes`
    e o `leadCount` das origens é ajustado.
- `/equipe`: gestão de equipe (`accounts`). Aprova/reprova pendentes, suspende/reativa
  (status `suspenso`) e exclui membros; indicadores por corretor vêm de `brokerStats`.
  "Adicionar Membro Manual" cria uma conta já ativa (senha inicial padrão `Skip@Pass`).
  A aba de convites (`/equipe?aba=convites`) lista, copia e revoga `inviteCodes`;
  "Gerar Código de Convite" cria um `FORJA-XXXXX` com até 10 usos.
- `/relatorios`: relatórios gerenciais (abre em `gerenciais`). Calculados no front a partir
  de `leadHistory` (com `region` e `redistributed`), `dailyQueue`, `stages`, `brokers` e
  `origins`. "Baixar CSV / Excel" exporta a visão ativa; os botões de PDF usam a impressão
  do navegador. Parado = lead ativo sem contato há mais de 5 dias.
  - `/relatorios/gerenciais`: KPIs, gargalo, as 15 etapas (média, avanço, parados),
    insights de perda, performance da equipe e leads mais velhos parados.
  - `/relatorios/classicos`: filtros de período/corretor/origem, funil de 14 etapas,
    ranking por corretor (com "PDF do Corretor"), volume diário, distribuição por
    origem/região e gestão de parados, follow-ups vencidos e redistribuídos.
- `/agenda`: agenda comercial de stands e visitas (`appointments`, `stands`, `leads`, `brokers`).
  Grade semanal 07h–22h (domingo a sábado) e lista mensal, com filtro por corretor e stand.
  A cor do cartão indica o tipo (visita, proposta, atendimento no stand, retorno); cancelados
  saem da grade e aparecem riscados na lista. "Novo Agendamento" exige lead vinculado e grava
  os alertas escolhidos (1h, 30min, 5min, na hora); clicar num compromisso abre os detalhes,
  com troca de status e exclusão. A API recusa horário fora de 07h–22h (400) e corretor com
  dois compromissos sobrepostos (409). "Novo Turno de Escala" (só gerência) abre o modal do turno
  (corretor, tipo, observações, dia, início e fim, `scheduleShifts`); os turnos aparecem na faixa
  "Escala" no topo da grade semanal, e clicar num turno mostra os detalhes e "Remover turno".
- Ícone de calendário no topo do menu (perfil): abre o painel "Retornos Pendentes", com os
  agendamentos do tipo `retorno` ainda em aberto (`/appointments?kind=retorno&pending=true`),
  do mais atrasado ao mais recente. Cada cartão tem ligar, WhatsApp e "Concluir" (status
  `realizada`). Fecha pelo próprio ícone, pelo X, por Esc ou clicando fora.
  Uma bolinha vermelha no canto superior direito do ícone mostra quantos retornos estão em aberto (some com
  zero; acima de 99 mostra "99+"); o número é recarregado ao trocar de tela e ao fechar o painel, e cai na hora ao
  concluir um retorno no painel.
- `/geracao-demanda`: calculadora de metas por engenharia reversa (`goals`, `demandMetrics`).
  Por mês de referência: meta da equipe e meta individual (VGV, visitas, pastas; salvas via PUT),
  realizado da equipe no mês contra a meta, taxas reais do funil e o volume necessário de leads,
  visitas agendadas, visitas realizadas e vendas. O alvo é a meta da equipe (ou a individual, se a
  da equipe for zero); o ticket médio (padrão R$ 600.000) é só um parâmetro local da calculadora.

- `/armazenamento`: armazenamento de leads em visão planilha (modelo
  `corretores/armazenamento_de_leads_vis_o_planilha_...`), sobre `leads`, `stages`, `origins`, `typologies`,
  `brokers` e `incomeRanges`. Filtros no cliente (busca por nome/telefone/e-mail, etapa, temperatura, NC, origem,
  tipologia, região e corretor, este um extra da gerência com "Sem corretor"), mais recentes primeiro, 25 por
  página. A região é texto livre, então as opções vêm dos próprios leads. Clicar na linha (ou no olho) abre a ficha
  completa do lead, somente leitura; o balão abre o WhatsApp. "Exportar CSV" baixa os leads filtrados com todos os
  dados cadastrais; "Novo Lead" abre `/leads/novo`.
  - "Sincronizar Planilha Meta" abre o modal "Sincronizar Planilha Google" (modelo `gerencia/sincroniza_planilha`,
    `components/import/sync-sheet-dialog.tsx`): status da configuração, ID da planilha e service account (editáveis em
    "Configurar"; aceita colar a URL inteira da planilha), última sincronização e pedido pendente, situação da Roleta do
    Dia ("Gerenciar Roleta" fecha o modal e abre a Roleta), mapeamento das colunas e abas lidas, "Testar Conexão"
    (`POST /metaAdsSettings/test`) e "Sincronizar Planilha Agora" (registra o pedido em `leadImports`, que acorda
    a sincronização da API; o modal recarrega após 6 s e mostra o resultado e a `message` de falha/aviso). A API lê a
    planilha sozinha a cada 1 min e distribui os leads do dia pela Roleta (ver `crm-app/README.md`).

- `/lancamentos`: lançamentos imobiliários (`launches`, `launchUnits`). Cartões com capa, status da obra (com o
  % concluído), selo de destaque, preço "a partir de", metragem/dormitórios/vagas e o resumo do espelho de vendas
  (vendidas, disponíveis, reservadas). Busca por nome, bairro ou cidade e filtro por status, no cliente.
  "Cadastrar Novo Lançamento" abre o modal (o mesmo usado no lápis para editar); a lixeira exclui o lançamento
  com as suas unidades. "Ver unidades & espelho" abre o espelho: muda o status de cada unidade, inclui e exclui
  unidades, e o resumo do cartão acompanha.

- `/propostas-comerciais`: propostas comerciais (`proposals`, `brokers`, `stages`). Cartões com tabela de pagamento,
  empreendimento, unidade, status, cliente (com "Ver Ficha do Lead" quando há lead vinculado), corretor, valor de
  venda (e o "De R$ ..." riscado quando há desconto), bonificação e data. Busca por cliente, empreendimento ou
  unidade e filtros por corretor e tabela, no cliente. O olho abre os detalhes, com troca de status e a ficha do
  lead; a lixeira exclui. Sem propostas (ou sem resultado nos filtros), aparece o estado vazio do modelo
  `corretores/propostas_comerciais_...` com "Gerar Proposta Agora". "Parâmetros Caixa (Gerente)" abre um modal
  para editar percentuais, taxas e as faixas do MCMV (`caixaSettings`).
- `/propostas-comerciais/nova` e `/propostas-comerciais/:id/editar`: montador de propostas (modelo
  `corretores/montador_de_propostas_...`), aberto por "Gerar Nova Proposta" e pelo lápis do cartão. Etapa 1:
  lead vinculado (opcional) e corretor responsável (extras da gerência), cliente, empreendimento (sugere os
  lançamentos cadastrados; nome igual a um lançamento grava o vínculo), unidade, tipologia, vagas, valor de tabela,
  desconto e valor final, bônus de ITBI (só na tabela Caixa), seleção da tabela e observações. "Salvar Proposta"
  grava como rascunho (ou mantém o status, ao editar); "Salvar e Gerar Proposta" grava como enviada.
  - Simulação (seção 2), recalculada a cada tecla em `utils/proposal-simulation.ts` com os Parâmetros Caixa:
    - Caixa: regra 80% Price / 90% SAC sobre a avaliação; uso interno com programa MCMV/SBPE, renda e avaliação
      (não vão para o documento do cliente); enquadramento automático na faixa do MCMV (taxa, prazo, teto do imóvel,
      comprometimento de renda) e o aviso de teto de financiamento aplicado; parcela pós-chave Price e 1ª SAC.
    - Direta/Especial: % do valor de venda pago na entrega das chaves.
    - Ato, previsão de entrega (sugerida pelo lançamento), até 3 sinais (com "Anual / Intermediária"), entrada
      diluída em até 84x com início automático (mês seguinte ao último sinal), no mês seguinte ao contrato ou
      escolhido, e meses de obra (sugeridos pela previsão de entrega).
    - Parcela da entrada: parcela fixa equivalente com correção na obra e pós-obra (Caixa e Direta); na Especial,
      saldo ÷ prazo, sem correção.
  - Comparativo de até 3 cenários editáveis; "Adicionar Cenário" e o botão de atualizar preenchem com a simulação.
  - Até 6 imagens (JPG, PNG, WEBP), reduzidas no navegador para 1600 px antes de enviar.
  - "Prévia de Impressão (PDF)": documento do cliente (sem renda e avaliação) num portal fora do `#root`;
    "Imprimir / Salvar PDF" usa a impressão do navegador (CSS `@media print` em `index.css`).

## Estrutura e estilos

- Estilos com **Tailwind CSS v4**; os tokens do design (cores, fontes, tamanhos)
  ficam no `@theme` de `src/index.css`. Não crie arquivos CSS por tela.
- Cada tela fica em uma pasta própria: `src/pages/<tela>/index.tsx`.
- Componentes reutilizáveis em `src/components`, chamadas à API em
  `src/services` e tipos em `src/types`.
