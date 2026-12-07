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
- **Roleta do dia**: uma por data; ordem de corretores para distribuir em round-robin os leads de "Encaminhar"
  sem corretor vindos de Meta ADS / Lead MVP / Site.
- **Equipe**: "Adicionar Membro Manual" cria conta já ativa (senha inicial padrão `Skip@Pass`); convites
  `FORJA-XXXXX` com até 10 usos.
- **Importação**: hoje só registra a solicitação (`leadImports` com status `pendente`); a leitura real de
  planilha/texto/Meta Ads ainda não existe no backend.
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
  - Montador: a etapa 1 (dados, valores, ITBI, tabela, observações) existe. A simulação de pagamento (sinais,
    entrada em até 84x, enquadramento Caixa/MCMV, cenários) ainda não existe; as regras de cálculo precisam ser
    confirmadas com o usuário.

## Perfis e telas

- Gerência: todas as telas atuais (ver `progress.md`).
- Corretor: modelos prontos em `pages_models/corretores`, nada implementado.
