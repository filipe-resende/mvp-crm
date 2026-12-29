# Regras de distribuição de leads (roleta, ofertas e "Lead Recebido")

Atualizado em 2026-12-10. Código: `LeadDistribution.cs` (roleta e "corretor ocupado"), `LeadOffers.cs` (alerta,
iniciar e recusar), `LeadBoard.cs` (o que aparece em cada coluna), `Lead.cs` (oferta no domínio).

## Entrada

1. Todo lead novo (criado, importado, Meta Ads) entra em **Lead Recebido** (`encaminhar`) **sem corretor**: é a fila.
2. A fila é atendida do mais antigo para o mais novo, pela data de entrada ou de volta à fila.

## Roleta

3. A **Roleta do Dia** de cada equipe (ou a Roleta Geral, só para os leads sem equipe) oferece os leads da fila aos corretores dela, um por vez e
   em rodízio. Roda sozinha em segundo plano e também pelos botões **Distribuir** e **Redistribuir**
   (o Redistribuir serve para quando a roleta muda no meio do dia, por exemplo um corretor incluído depois).
4. A roleta **oferece**, não associa: o lead continua sem corretor até ele iniciar o atendimento.
5. Lead que voltou para a fila não é oferecido de novo a quem o devolveu, salvo se esse for o único corretor da roleta.

## Oferta (alerta "Lead oferecido a você")

6. O alerta abre sozinho na tela do corretor, com som, toda vez que cai um lead para ele.
7. Ele tem **1 minuto** para **Iniciar atendimento**. Clicar em Ligar ou WhatsApp no alerta também inicia.
8. Ao iniciar, o lead **passa a ser dele**, entra na equipe dele e vai para **Tentativa de Contato**.
9. **Passar para o próximo corretor** ou deixar o minuto acabar: o lead volta para a fila e vai para o próximo
   corretor livre.
10. A gerência vê no cartão "Oferecido a Fulano até HH:MM".
11. Lead encaminhado à mão já é do corretor: aparece no alerta com o prazo para agendar ("Agende até dd/mm às HH:MM").

## Prazo para agendar (6 dias, desde 2026-12-10)

- O corretor tem **6 dias corridos** (desde que recebeu o lead: encaminhamento ou início do atendimento, `assignedAt`)
  para **agendar** com o lead. Sem agendamento, o lead volta para a fila (Encaminhar, sem corretor), com a nota
  "Devolvido à fila em ...: Fulano não agendou com o lead em 6 dias." (`ReturnStaleLeadsCommand`,
  `LeadAutomation:ReturnAfterDays`).
- **Só agendamento conta**: compromisso da Agenda não cancelado criado depois do recebimento. Mudar de etapa não segura
  mais o lead (antes, a regra era de 12 h e mudar de etapa contava).
- Vale nas etapas antes da visita (Encaminhar até Agendar); de Visita Agendada em diante o lead não é devolvido.

## Corretor ocupado (a roleta pula)

12. Com uma oferta aberta: recebe uma oferta por vez.
13. Com **10 ou mais leads pendentes** em "Lead Recebido": volta a receber quando **puxa** (inicia) esses leads
    e fica abaixo de 10.
    Pendentes são os leads encaminhados à mão para ele e ainda não iniciados, mais os leads sem corretor que a roleta
    ofereceu por último a ele.

## Coluna "Lead Recebido" do corretor (histórico)

14. Mostra os leads dele ainda não iniciados e, como histórico, os que a roleta ofereceu a ele e ele não
    iniciou. Esses seguem **sem corretor** (não são dele) e a roleta continua oferecendo ao próximo.
    Durante o minuto da oferta, o lead não é oferecido a mais ninguém.
15. No cartão do histórico há **Iniciar** (puxa o lead: passa a ser dele e vai para Tentativa de Contato),
    WhatsApp e Ver lead. Não há Mover, Encaminhar nem Excluir.
16. Um lead fica no histórico de **um corretor só**: o último a quem foi oferecido. Quando a roleta o oferece ao
    próximo, ele sai de vez do histórico do anterior.
17. Quando outro corretor inicia o atendimento, o lead sai do histórico de vez, porque passa a ter corretor.

## Dashboard e relatórios

18. Cada oferta conta como **lead recebido** pelo corretor naquele dia, mesmo sem ele iniciar. Oferta aceita
    conta uma vez só. Lead oferecido a dois corretores conta para os dois.
19. Os números vêm dos leads e do registro de eventos (`LeadEvents`: entrada, mudança de etapa, recebido,
    oferecido), no horário de Brasília. Mudanças de etapa anteriores a 2026-12-09 não têm data registrada.

## Mover de etapa

20. Toda mudança fica anotada no lead: com observação, "Conversa Iniciada 09/12/2026 14:35: nota"; sem
    observação, "Movido de X para Y em dd/mm/aaaa HH:mm".
