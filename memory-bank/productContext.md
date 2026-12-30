# Product Context — telas, fluxos e regras

Detalhes de cada rota ficam em `crm-web/README.md` (telas) e `crm-app/README.md` (API). Aqui ficam o vocabulário
e as regras de negócio que atravessam módulos.

## Vocabulário

- **Lead**: potencial comprador. Tem etapa, temperatura (`quente|morno|frio`), consciência (`NC0..NC3`),
  origem, corretor (opcional), tipologia, faixa de renda etc.
- **Etapa (stage)**: coluna do pipeline. 15 etapas, em ordem: Encaminhar → Tentativa de Contato → Conversa
  Iniciada → Retorno → Follow-Up → Agendar → Visita Agendada → Não Compareceu → Visita Realizada → Proposta
  Apresentada → Negociação/Pasta → Reserva → Venda Concluída → Ativações → Lead Perdido. Cada etapa guarda um
  contador `total` exibido no kanban (o front ajusta ao mover/criar lead).
- **Origem**: canal de captação (Meta ADS, Site Forja, Indicação, Bolsão...). `originVariants` são nomes
  legados que a tela de Origens unifica em origens oficiais.
- **Corretor (broker)**: quem atende o lead. `accounts` são as contas de acesso da equipe (status
  `pendente|ativo|suspenso|reprovado`), ligadas a um `broker`.
- **Stand**: ponto de venda físico (Stand Castelo, Silva Lobo, Cristiano Machado, Conecta).
- **VGV**: valor geral de vendas; o painel do gerente usa ticket médio fixo de R$ 600.000.

## Regras de negócio relevantes

- **Pipeline**: mover lead = `PATCH /leads/{id}` com `stageId`; o front também ajusta o `total` das etapas.
  Criar lead valida nome, telefone e origem e avisa duplicidade de telefone em tempo real.
- **Roleta do dia**: uma por data; "Roleta Ativa" (`isActive`) pausa a roleta sem perder a ordem (em funcionamento =
  ativa **e** com corretores); a distribuição do pool usa só a roleta de hoje. Ordem de corretores para distribuir em round-robin os leads de "Encaminhar"
  sem corretor vindos de Meta ADS / Lead MVP / Site. **Roleta Geral** (2026-12-09): gerente regional, diretor e
  superadmin montam uma roleta sem equipe, com corretores de qualquer equipe; ela distribui só os leads
  sem equipe, que são do regional (desde 2026-12-29; os de uma equipe esperam a roleta do gerente), e o lead passa para a equipe do corretor que o recebe.
- **Cargos e equipes**: gerente regional, diretor e superadmin veem sempre todas as equipes (sem seletor no menu;
  a equipe é escolhida no próprio formulário da planilha do Meta Ads e do cadastro de corretor);
  gerente vê só a equipe dele (ele e os corretores dele); corretor vê só os próprios dados. Gerente cadastra só
  corretores, sempre na equipe dele. Cada equipe tem planilha do Meta Ads e Roleta do Dia próprias.
- **Cadastros por cargo**: gerente → corretores; gerente regional → gerentes e corretores; diretor e superadmin →
  todos; corretor → ninguém. Não há "times": a equipe é o gerente e os corretores dele.
- **Distribuição automática** (API, a cada ciclo de 1 min): só os leads da fila que entraram **hoje** (criados ou
  devolvidos); se a roleta estiver pausada, distribui quando voltar. Os de dias anteriores esperam o gerente.
- **Prazo para agendar (6 dias, 2026-12-10)**: lead com corretor, numa etapa antes da visita, sem agendamento em 6
  dias corridos volta para a fila (Encaminhar), com nota no histórico, e é redistribuído. Mudar de etapa não conta
  (ver `leadDistributionRules.md`).
- **Filtros Equipe e Corretor (2026-12-10)**: nas 4 abas do Dashboard e nos 2 relatórios, ao lado do período. Equipe
  só para quem vê todas as equipes; o corretor não vê os filtros.
- **Planilha Meta Ads**: lida a cada 1 min; duplicado = mesmo id do Meta, telefone ou e-mail, e nunca altera o lead
  existente. Abas com ou sem cabeçalho, com a mesma leitura do upload (regras em `crm-app/README.md`, "Leitura das abas").
- **Equipe**: "Adicionar Membro Manual" cria conta já ativa (senha inicial padrão `Skip@Pass`); convites
  `FORJA-XXXXX` com até 10 usos.
- **Importação**: planilha/texto só registram a solicitação (`leadImports` `pendente`); pedidos `meta-ads` são
  processados pela sincronização automática (concluído/erro com o resumo).
- **Lead parado** (relatórios): lead ativo sem contato há mais de 5 dias.
- **Agenda** (2026-12-06):
  - Compromisso = `appointment` com tipo (`visita|proposta|stand|retorno`), stand, **lead obrigatório**, corretor
    (padrão: corretor do lead), início, duração (15–240 min, padrão 60), observações e alertas sonoros
    (`[60,30,5,0]` minutos antes).
  - Janela da agenda: início entre **07:00 e 22:00** (Brasília).
  - Um corretor não pode ter dois compromissos não cancelados sobrepostos (API devolve 409).
  - Status: `agendada → confirmada → realizada | nao-compareceu`, ou `cancelada` (sai da grade, aparece riscado
    na lista; pode ser reaberto).
  - Os alertas são só gravados; **o disparo do som ainda não existe**.
- **Retornos pendentes** (2026-12-07): são os agendamentos com `kind = retorno` e status `agendada` ou
  `confirmada`, inclusive os atrasados. Abertos pelo ícone de calendário do perfil no menu lateral;
  "Concluir" muda o status para `realizada`. A lista mostra os retornos de toda a equipe (visão da gerência);
  na visão do corretor deverá ser filtrada pelo `brokerId` dele.

- **Geração de Demanda / metas** (2026-12-07):
  - Meta mensal (aaaa-mm) com VGV, visitas e pastas. Escopo `equipe` (uma por mês, definida pela gerência) ou
    `individual` (uma por usuário/mês, do usuário logado).
  - Realizado e taxas vêm do `leadHistory`, contando eventos no mês: leads (`createdAt`), visitas agendadas
    (`scheduledAt`), realizadas (`visitedAt`), pastas (`negotiationAt`), vendas e VGV (`closedAt`/`saleValue`).
  - Sem base no mês para alguma taxa, a API usa os últimos 3 meses.
  - Calculadora: alvo = VGV da equipe (ou o individual, se a da equipe for 0) → vendas = ⌈alvo ÷ ticket⌉ →
    visitas realizadas = ⌈vendas ÷ taxa visita→venda⌉ → agendadas = ⌈realizadas ÷ taxa agendada→realizada⌉ →
    leads = ⌈agendadas ÷ taxa lead→agendada⌉. Ritmo: leads e agendamentos por dia útil, visitas por semana.
  - Ticket médio (padrão R$ 600.000, `FIXED_TICKET`) é parâmetro local, não é salvo.
  - Como a gerência não tem carteira, o card "Seu Realizado" do modelo virou "Realizado da Equipe no Mês"; na
    visão do corretor deverá usar `demandMetrics?brokerId=`.

- **Lançamentos** (2026-12-07):
  - Empreendimento com status da obra (`breve-lancamento|em-construcao|fase-final|pronto-morar`), localização
    (bairro, cidade, UF), preço "a partir de", % de obra, faixas de metragem/dormitórios/vagas, capa, lazer,
    diferenciais e destaque (destaques aparecem primeiro).
  - **Espelho de vendas** = unidades do lançamento com status `disponivel|reservada|vendida`. O cartão mostra
    vendidas/total e as contagens por status. Excluir o lançamento exclui as unidades.
  - Ainda não há ligação entre unidade e lead/venda (reservar/vender é só a troca de status).

- **Propostas comerciais** (2026-12-07):
  - Proposta = unidade de um empreendimento para um cliente, numa tabela de pagamento (`caixa` = Banco Caixa,
    `direta` = Direta Construtora, `especial` = Especial sem correção), com valor de venda, valor de tabela
    de tabela (a diferença é o desconto, mostrado como "De R$ ..." riscado), tipologia, vagas e bônus de ITBI +
    registro (permitido **só** com a tabela Caixa).
  - Status `rascunho → enviada → aceita | recusada`. "Criado por" = corretor da proposta.
  - Montador completo: dados, valores, ITBI, tabela, simulação (Caixa: 80% Price/90% SAC da avaliação,
    enquadramento MCMV/SBPE e teto; Direta/Especial: % pago nas chaves), ato, até 3 sinais, entrada em até 84x
    (corrigida na Caixa/Direta, fixa na Especial), parcela pós-chave, até 3 cenários, até 6 imagens e prévia em PDF.
    Renda e avaliação são uso interno e não vão para o documento do cliente.
  - Parâmetros Caixa (Gerente): percentuais, taxas, correção da entrada e faixas do MCMV, editáveis na listagem.

## Perfis e telas

- Gerência: todas as telas atuais (ver `progress.md`).
- Corretor: modelos prontos em `pages_models/corretores`, nada implementado.
