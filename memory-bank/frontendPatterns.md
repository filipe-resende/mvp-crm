# Frontend Patterns — `crm-web`

## Estrutura

```
crm-web/src/
├─ App.tsx                 Rotas (React Router). Telas logadas ficam dentro de <RequireAuth><AppLayout/></RequireAuth>.
├─ pages/<tela>/index.tsx  Uma pasta por tela (rotas aninhadas = subpastas, ex.: dashboard/visao-geral).
├─ components/<area>/      Componentes da área (agenda, dashboard, pipeline, reports, settings, team...).
│  └─ <area>-styles.ts     Strings de classes Tailwind reutilizadas pela área.
├─ services/<recurso>.service.ts   Chamadas à API (sempre via services/api.ts).
├─ types/<recurso>.ts      Tipos do contrato da API.
└─ utils/<recurso>.ts      Funções puras (datas, formatação, validação, cálculos).
```

Arquivos em kebab-case; componentes React em PascalCase com `export default` no fim; tipos com `interface`
para objetos e `type` para uniões de strings.

## Layout e navegação

- `components/layout/app-layout.tsx`: menu lateral (perfil, aviso urgente, botão "Criar Lead", itens de menu,
  "Sair da conta"). Os itens ficam no array `NAV_ITEMS`, na ordem do modelo
  `pages_models/gerencia/dashboard_jpaiva_imob_gerencia`. **Item sem `to` aparece como "Em breve"** (botão sem
  ação) — ao criar a tela, basta adicionar o `to`.
- Cada página começa com `<main className="relative z-10 flex-1 min-w-0 p-5 lg:p-6 flex flex-col gap-5">`.
- Abas por rota aninhada (`/dashboard/*`, `/configuracoes/*`) ou por query string (`/equipe?aba=convites`).

## Imports

- **Alias `@/` = `src/`** (desde 2026-12-07; `paths` no `tsconfig.app.json` + `resolve.alias` no `vite.config.ts`).
  Use `@/services/...`, `@/components/...`, `@/utils/...` em vez de `../../`. Imports da mesma pasta (`./x`)
  continuam relativos. Sem `baseUrl`: está depreciado no TypeScript 6 e quebra o `tsc -b`.

## Acesso à API

- **Requests com axios** (desde 2026-12-07): `services/api.ts` cria a instância `http` (`axios.create`, base
  `/api` — proxy do Vite para :5217). Interceptor de request põe o Bearer da sessão; interceptor de response
  converte erro HTTP em `ApiError(status)` e, **em 401 (exceto no login), limpa a sessão e manda para `/login`**.
  Os services usam os helpers `apiGet(path, params?)/apiPost/apiPatch/apiPut/apiDelete` (devolvem só o `data`;
  204 → `undefined`). Query string sempre via `params` (`apiGet('/goals', { month })`), nunca montada à mão.
  Não usar `fetch` direto. Erros viram `ApiError(status)` —
  o corpo do ProblemDetails não é repassado, então as mensagens de erro na tela são escolhidas pelo status
  (ex.: 409 → "o corretor já tem compromisso nesse horário").
- Sessão em `sessionStorage` (`services/session.service.ts`), com o usuário, o token e a expiração.
- Um service por tela/recurso expõe funções nomeadas (`fetchXxxData`, `createXxx`, `updateXxxStatus`,
  `deleteXxx`). Lookups de uma tela são buscados juntos com `Promise.all` em `fetchXxxLookups()`.
- Datas enviadas à API no fuso de Brasília: `toSaoPauloIsoString(date)` (`utils/format.ts`), ou
  `"aaaa-mm-ddThh:mm:00-03:00"`. Como a API devolve `-03:00`, data/hora podem ser lidas por fatia da string
  (`scheduledAt.slice(0, 10)`), sem depender do fuso do navegador.

## Estado e carregamento (padrão das páginas)

- `useState` + `useEffect` com flag `isCancelled` para ignorar respostas antigas; `reloadKey` para recarregar.
- Enquanto a **tela** carrega: skeleton com o formato dela (`components/ui/skeleton.tsx`: `KanbanSkeleton`,
  `DashboardSkeleton`, `TableSkeleton`, `CardGridSkeleton`, `AgendaSkeleton`, `ListSkeleton`, `FormSkeleton`, ou o bloco
  `Skeleton`; desde 2026-12-09). `<LoadingState label="..." />` fica para modais e trechos pequenos. Erro:
  `<LoadErrorBanner message="..." onRetry={reload} />` (`components/settings/load-state.tsx`).
- Animações respeitam "reduzir movimento" (`motion-reduce:`). Cartão do pipeline que muda de coluna desliza com View
  Transitions (`utils/view-transition.ts`, `animateLeadMove`; o cartão tem `data-lead-id`).
- Feedback de ações: `<StatusMessage feedback={{ tone: 'success' | 'error' | 'info', text }} />`.
- Após mutação, atualizar o estado local com o objeto devolvido pela API (`map`/`filter`), em vez de recarregar
  tudo; recarregar só quando a mudança pode afetar o intervalo exibido.
- Filtros simples (corretor, stand, busca) são aplicados no cliente sobre os dados já carregados.

## Modais

- `role="dialog"`, `aria-modal`, `aria-labelledby`, fundo `bg-light-on-background/35 backdrop-blur-sm`,
  fechar com Esc e clique fora (bloqueado enquanto salva), botão "Cancelar" + botão primário no rodapé.
- Na agenda isso virou o componente `components/agenda/dialog-shell.tsx` (`size="lg"` para formulários largos,
  usado em Lançamentos); o modal de equipe
  (`team/add-member-dialog.tsx`) ainda tem a moldura inline.
- Formulários: `noValidate`, validação no submit com objeto `errors` por campo, `aria-invalid`, mensagem em
  `text-light-error`; classes de campo em `components/lead/form-styles.ts` (`inputClass`, `selectClass`,
  `borderClass(hasError)`).

## Estilos

- **Somente Tailwind v4**; tokens do design no `@theme` de `src/index.css`. Não criar CSS por tela.
- Cores com prefixo `light-` (`bg-light-primary`, `text-light-on-surface-variant`,
  `bg-light-surface-container-lowest`...) e cores semânticas `success`, `warning`, `accent`
  (`bg-success-container`, `text-on-warning-container`...). Confira o nome no `index.css` antes de usar.
- Tipografia por token: `font-headline` (Space Grotesk), `font-body` (Inter), `font-mono` (Space Mono) e
  tamanhos `text-headline-lg`, `text-title-md`, `text-body-sm`, `text-label-md`, `text-mono-sm`...
- Ícones: Material Symbols (`<span className="material-symbols-outlined" aria-hidden="true">nome</span>`);
  ícone preenchido com a classe `icon-filled`.
- Superfícies "vidro": `bg-light-surface-container-lowest/80 backdrop-blur-xl border ... ring-1
  ring-light-outline-variant/40 shadow-sm rounded-lg`.
- Ao implementar um modelo de `pages_models`, copie a estrutura e as classes do HTML e troque os dados fixos
  e o `<script>` por estado React + API.

## Qualidade

- TypeScript strict; nada de `any`. Rodar `pnpm typecheck` e `pnpm lint` antes de concluir.
- Acessibilidade: `aria-label` em botões só com ícone, `aria-pressed` em botões de alternância, `role="alert"`
  em erros.
- Identidade visual (2026-12-09): marca MVP BH, azul-marinho, branco e vermelho. `light-primary` = azul `#152b57`,
  `accent`/`light-secondary` = vermelho; neutros azulados. Logo em `components/brand/mvp-logo.tsx` (mesmo desenho do
  `public/favicon.svg`); cabeçalho azul com o logo no topo do menu lateral e na barra do celular.
- Redesenho com a skill frontend-design (2026-12-09): fonte única **Archivo** (variável; `.font-headline`/`.font-display`
  em largura 80%, `.font-mono` = Archivo com algarismos tabulares). Menu lateral sólido `bg-ink` (#0c1a36); item ativo
  com o fio vermelho vertical do logo (`before:bg-accent`). Sem efeito de vidro (`backdrop-blur` só em fundo de modal),
  sem manchas de cor no fundo, cartões brancos com borda fina. Rótulos em caixa normal (sem `uppercase`, exceto a
  proposta impressa e o campo UF). Vermelho = sinal (ativo, urgente, criar); botão vermelho sólido usa `text-white`.
  Login em duas colunas: marca azul à esquerda, formulário à direita.
- Menu lateral recolhível no computador (2026-12-09): aba azul em meia-pílula na borda direita do menu, alinhada ao
  centro do logo (pedido do usuário; 16px para caber na margem da página sem encostar no título; fica fora do `<aside>`
  que rola), seta `chevron_left`/`chevron_right`; logo centralizado. Recolhe para faixa de ícones de 72px; nomes viram `title` + `lg:sr-only`;
  estado em `localStorage` (`mvp-crm:sidebar-collapsed`). No celular segue o menu do topo.
