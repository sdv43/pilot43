# @pilot43/playground

Живой дашборд экранов, внутренних состояний, UI Kit и прототипов новых фич. Источник дизайна — код, а не Figma.

## Запуск

Из корня репозитория:

```bash
npm run dev:playground
```

Откроется Vite dev-сервер на `http://localhost:5174` (или следующем свободном порту — смотрите вывод команды).

Production-сборка дашборда (не нужна для расширения, `chrome-ext` его не импортирует):

```bash
npm run build -w @pilot43/playground
npm run preview -w @pilot43/playground
```

## Тема дашборда

Внизу левого сайдбара есть переключатель **«Тема интерфейса»** (`Light` / `Dark` / `Авто`):

- тема сохраняется в `localStorage` (`playground:shell-theme`) и применяется до первого рендера — без мигания;
- `Авто` следует системной теме ОС (`prefers-color-scheme`);
- на доске, в фокусе, Compare и UI Kit тема превью по умолчанию следует теме интерфейса (поэтому при тёмной теме интерфейса сразу открываются и тёмные экраны расширения). Каждый раздел при этом имеет свой переключатель темы превью — можно смотреть тёмную оболочку со светлыми экранами и наоборот;
- смена темы в уже открытых превью идёт через `postMessage` внутрь iframe — фреймы **не перезагружаются**, поэтому состояние экрана (открытые меню, введённый текст) сохраняется и тема переключается мгновенно.

## Разделы дашборда

- **Дерево веток** (`#/explore`, главная страница) — основная навигация по экранам и их внутренним состояниям. Корни дерева — основные экраны в базовом состоянии, внутри — их состояния и смысловые подгруппы (можно любой глубины через `parent`). Два режима (переключатель сверху):
  - **Проводник**: слева дерево со счётчиками состояний, поиском (`/`), фильтрами по типу (`Ошибки`, `Меню / диалоги`) и клавиатурной навигацией (`↑ ↓ ← →`, `Enter`); справа схема выбранной ветки «**родитель сверху → подгруппы → состояния**» и крупное живое превью выбранного узла (закреплено при прокрутке, с индикатором `Готово` / `Ошибка setup`); внизу карточки остальных корневых экранов для быстрого перехода между ветками.
  - **На холсте**: mind-map выбранной ветки без левой панели — основной экран сверху, подгруппы и карточки состояний ниже, соединённые SVG-линиями. Фон перетаскивается (pan), колесо прокручивает, `Ctrl+колесо` (или кнопки `−`/`+`) масштабирует, «Вписать» подгоняет масштаб под окно. Клик по карточке открывает плавающий инспектор с живым превью справа. Выбор другой ветки — через селектор сверху или поиск по всем веткам.
  - Кнопка **«Новое состояние»** (и кнопки «+» у подгрупп) копирует в буфер обмена готовый промпт для AI-агента, чтобы добавить сценарий сразу с правильными `parent` и `subgroup` в эту ветку.
- **Плитка экранов** (`#/board`) — старый вариант плоской плитки со всеми экранами (поиск, фильтры по группам и тегам, плотность сетки, общая тема Light/Dark и режим «без анимаций»). Превью монтируются лениво при прокрутке.
- **Фокус** (`#/focus/<scenarioId>`) — один экран крупно:
  - слева список всех состояний его группы для быстрого переключения;
  - ширина панели (пресеты + ввод), высота, масштаб (`Вписать`, `50%`–`125%`);
  - тема `Light / Dark / System`, кнопка «Сбросить» (чистый перезапуск фрейма), «Без анимаций», «Отдельно» (открыть URL фрейма в отдельной вкладке для DevTools и скриншотов);
  - индикатор статуса `Готово` / `Ошибка setup` — показывает, дошёл ли сценарий до целевого состояния.
- **UI Kit и токены** (`#/kit`) — базовые компоненты из `@pilot43/web` и дизайн-токены с переключением светлой/тёмной темы.
- **Прототипы фич** (`#/prototypes/<prototypeId>`) — сравнение вариантов новой фичи:
  - **Бок о бок** — все варианты рядом в одном выбранном состоянии; переключатели состояния, темы и ширины синхронны для всех колонок;
  - **Матрица состояний** — все варианты во всех состояниях сразу;
  - заметки к каждому варианту (сохраняются в `localStorage` браузера), кнопка «Промпт для доработки» (копирует готовый промпт для AI-агента).
  - В сайдбаре кнопка **«Промпт: новая фича (3 варианта)»** копирует шаблон промпта для генерации новой фичи.

## Архитектура

- Дашборд (`index.html` → `src/app/`) и фрейм превью (`frame.html` → `src/frame/`) — две точки входа одного Vite-приложения.
- Каждое превью рендерится в `<iframe src="/frame.html?...">` того же origin. Это изолирует:
  - `createHashRouter` (у каждого окна свой `location.hash`);
  - тему (`data-theme` на `<html>` фрейма и синглтон `useStore` в своём realm);
  - Popover API (верхний слой документа) и тосты;
  - внутреннее состояние прототипов (`MemoryRouter` внутри фрейма).
- Существующие экраны монтируются штатно через `mountApp` и `mountContextReport` из `@pilot43/web` с моковым `client` — это **тот же код, который рендерится в расширении**.
- Прототипы монтируются внутри `QueryClientProvider + ApiClientProvider + MemoryRouter + ErrorBoundary + ToastProvider` (`src/frame/PrototypeHost.tsx`).
- Каждое превью после завершения монтирования и шагов `setup` выставляет `document.documentElement.dataset.playgroundReady = "true"` (и `playgroundSetupError`, если шаг не нашёл элемент). Это удобно для Playwright-скриншотов.

## Моковый `ApiClient` (`src/mock/createMockApiClient.ts`)

- Реализует **весь `Required<ApiClient>`** — TypeScript гарантирует соответствие `@pilot43/protocol` при изменении протокола.
- Данные — in-memory копия сидов из `@pilot43/web/testing/seed` и `@pilot43/web/testing/context-report-fixtures`.
- Работают CRUD воркспейсов, чатов, провайдеров, промптов, скиллов, настроек и MCP.
- `chatMessageSend` и `chatMessageRunRetry/Resume/Answer` реально стримят текст ассистента через `subscribe` (`messageRunStreamed` / `messageRunUpdated`), `chatMessageRunStop` останавливает стриминг.
- Поддерживает кастомизацию под сценарий:
  - `seed?: Partial<MockSeed>` — замена коллекций сидов (воркспейсы, чаты, запуски, скиллы…);
  - `overrides?: Partial<ApiClient>` — переопределение методов (например, возврат `Promise.reject(new Error(...))` для ошибки);
  - `pending?: (keyof ApiClient)[]` — методы, которые никогда не резолвятся (состояния загрузки / скелетона).

## Как добавить состояние существующего экрана

Добавьте `ScenarioDefinition` в подходящий файл `src/shared/scenarios/` (`chat.ts`, `settings.ts`, `workspaces.ts`, `skills.ts`, `report.ts`) — он появится в дереве, в схеме ветки, на холсте и в плитке автоматически.

**Чтобы состояние попало в нужную ветку дерева, задайте:**

- `parent` — id основного сценария, к которому относится состояние (например `"chat-conversation"` или `"settings-mcp"`). Без `parent` сценарий сам становится корнем дерева — новым основным экраном.
- `subgroup` — название смысловой папки внутри ветки (например `"Ошибки и сбои"`, `"Меню и вложения"`). Существующие названия подгрупп смотрите в `src/shared/scenarios/hierarchy.ts`.

`parent` и `subgroup` можно указать прямо в определении сценария (приоритет выше) либо в центральной карте `src/shared/scenarios/hierarchy.ts`.

Пример:

```ts
{
  id: "settings-mcp-test-fail",
  title: "MCP — сервер недоступен",
  group: "settings",
  parent: "settings-mcp",
  subgroup: "Редактор сервера",
  kind: "app", // "app" — сайдбар (hash-роут), "report" — context report
  route: "/settings/mcp/github",
  readyTestId: "mcp-server-test",
  tags: ["error"],
  overrides: {
    mcpServerToolsGet: () => Promise.reject(new Error("fetch failed")),
  },
  setup: async (ctx) => {
    await ctx.clickTestId("mcp-server-test")
    await ctx.sleep(500)
  },
}
```

`ctx` (`SetupContext`) предоставляет `clickTestId`, `clickRole`, `clickText`, `fillTestId`, `selectTestId`, `waitForTestId`, `waitForRole`, `waitForText`, `press`, `setInputFile`, `scrollToText`, `sleep`, `queryAllTestId` и `document` — этого достаточно, чтобы довести любой внутренний UI-стейт (открытое меню, заполненная форма, открытый диалог) до воспроизводимого состояния.

## Как добавить прототип новой фичи (например, 3 варианта)

Создайте папку `src/prototypes/<slug>/` (slug в kebab-case). Реестр подхватывает папки автоматически через `import.meta.glob` — регистрировать вручную нигде не нужно.

```
src/prototypes/<slug>/
  index.ts
  data.ts                  # (опционально) общие данные состояний для вариантов
  option-a/OptionA.tsx + OptionA.module.css
  option-b/OptionB.tsx + OptionB.module.css
  option-c/OptionC.tsx + OptionC.module.css
```

`index.ts`:

```ts
import { definePrototype } from "../../shared/types"
import { OptionA } from "./option-a/OptionA"
import { OptionB } from "./option-b/OptionB"
import { OptionC } from "./option-c/OptionC"

export default definePrototype({
  id: "my-feature",
  title: "Название фичи",
  description: "Что решаем и какие подходы сравниваем",
  width: 400,
  height: 720,
  states: [
    { id: "default", label: "Обычное" },
    { id: "empty", label: "Пусто" },
    { id: "loading", label: "Загрузка" },
    { id: "error", label: "Ошибка" },
  ],
  variants: [
    {
      id: "a",
      label: "Вариант A — Inline",
      summary: "Суть подхода одной фразой",
      pros: ["..."],
      cons: ["..."],
      component: OptionA,
    },
    // b, c
  ],
})
```

Компонент варианта принимает `{ stateId }: PrototypeComponentProps` — по нему он показывает нужное состояние. Состояние внутри варианта (открытые табы, переключатели) делайте локальным через `useState` и **сбрасывайте при смене `stateId`** (хост передаёт `key`, содержащий `stateId`, поэтому обычный `useState(initial)` сбрасывается автоматически при переключении состояния).

### Правила, чтобы прототипы переиспользовались в расширении

1. **Компоненты**: берите из `@pilot43/web/components` (`Button`, `IconButton`, `Badge`, `Input`, `Textarea`, `Select`, `Checkbox`, `Radio`, `Toggle`, `SegmentedControl`, `Dialog`, `Field`, `Card`, `Spoiler`, `Loader`, `TagInput`...). Не рисуйте свои копии кнопок и инпутов. Если в вариантах появился новый переиспользуемый примитив — добавьте его в `packages/web/src/app/components` и импортируйте оттуда.
2. **Стили**: CSS Modules (`*.module.css`), без Tailwind и без inline-цветов. Используйте токены из `@pilot43/web/styles.css` (`var(--bg-canvas)`, `var(--text-primary)`, `var(--accent-default)`, `var(--space-*)`, `var(--radius-*)`, `var(--font-*)`, `var(--shadow-*)`).
3. **Иконки**: `lucide-react`.
4. **Никакой платформенной привязки**: не обращайтесь к `chrome.*` и не импортируйте `@pilot43/chrome-ext`, `agent` или `agent-browser` (проверяется ESLint).
5. **В `.tsx` экспортируйте только компоненты** (правило `react-refresh/only-export-components`); типы, константы и данные — в `types.ts` / `data.ts`.
6. Не оставляйте неиспользуемые классы в `.module.css` (проверяется `npm run check-unused-css`).

## Перенос выбранного варианта в расширение

1. Перенесите код выбранного варианта в `packages/web` (`src/app/pages/...` для экрана или `src/app/components/...` для блока) и подключите в `router.tsx` / нужном родительском компоненте.
2. Если фиче нужны новые данные или действия бэкенда — добавьте методы в `ApiClient` в `packages/protocol/src/api-client.ts` (типизированный мок сразу подсветит, что его нужно дополнить), реализуйте их в моке `createMockApiClient.ts`, бэкенде (`packages/agent`) и клиенте расширения (`chrome-ext`).
3. Убедитесь, что в дашборде прототип выглядит так же, когда отрендерен уже из `packages/web` (добавьте его роут как `ScenarioDefinition` в `src/shared/scenarios/`).
4. Закоммитьте прототипы до удаления — тогда отклонённые варианты останутся в истории git, а папку `src/prototypes/<slug>` можно удалить, чтобы дашборд не засорялся.

## Проверки перед завершением задачи

```bash
npx tsc -p packages/playground/tsconfig.json --noEmit
npx eslint packages/playground/src
npx stylelint "packages/playground/**/*.css"
npm run check-unused-css
npx vitest run --project playground
```
