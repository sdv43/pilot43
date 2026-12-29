# Pilot43 — архитектура UI и прототипирование

Источник дизайна — **код**, а не Figma:

- Токены и темы: `packages/web/src/index.css` (`--bg-canvas`, `--space-*`, `--font-*`, `light-dark(...)`).
- Библиотека компонентов и экранов: `packages/web/src/app` (пакет `@pilot43/web`).
- Расширение (`@pilot43/chrome-ext`) лишь подключает `mountApp` / `mountContextReport` из `@pilot43/web` и передаёт реальный `ApiClient`. В `packages/web` запрещён `chrome.*` и доступ к данным идёт через `ApiClient` (`@pilot43/protocol`).

## Playground (`packages/playground`, `@pilot43/playground`)

Дашборд экранов, внутренних состояний, UI Kit и прототипов новых фич.

- Запуск: `npm run dev:playground` → `http://localhost:5174`.
- Подробная инструкция и примеры: `packages/playground/README.md`.
- Полный текст правил для генерации прототипов также копируется кнопкой «Промпт: новая фича (3 варианта)» в сайдбаре дашборда (`packages/playground/src/app/promptTemplates.ts`).

### Короткие правила при работе с прототипами

1. Новые UI-фичи по запросу «сделай N вариантов» оформляются папкой `packages/playground/src/prototypes/<slug>/` с `index.ts` (`export default definePrototype(...)`) и папками вариантов. Подхват автоматический через `import.meta.glob`.
2. Варианты должны давать **разные UX-подходы** (например, inline vs выдвижная панель vs модалка), каждый — с общим набором состояний через проп `stateId` (`PrototypeComponentProps`).
3. Собирать варианты из компонентов `@pilot43/web/components` и иконок `lucide-react`. Стили — CSS Modules и `var(--token)` из `index.css`. Без Tailwind, без `chrome.*`, без импортов из `chrome-ext`/`agent` в `packages/playground/src`.
4. В `.tsx` экспортировать только компоненты (`react-refresh/only-export-components`); данные и хелперы класть в `.ts`.
5. Для существующих экранов новые состояния добавляются в `packages/playground/src/shared/scenarios/*.ts` (`seed`, `overrides`, `pending`, `store`, `readyTestId`, `setup(ctx)`). Они используют тот же код `mountApp`/`mountContextReport`, что и расширение. Обязательно указывайте `parent` (id основного сценария, например `chat-conversation` — без `parent` сценарий становится новым корнем дерева) и `subgroup` (подгруппа внутри ветки; существующие названия — в `packages/playground/src/shared/scenarios/hierarchy.ts`). Главный экран дашборда — `#/explore` («Дерево веток»: режим «Проводник» и «На холсте»); старая плитка осталась на `#/board`.
6. После генерации прототипа или сценария обязательно проверить:

```bash
npx tsc -p packages/playground/tsconfig.json --noEmit
npx eslint packages/playground/src
npx stylelint "packages/playground/**/*.css"
npm run check-unused-css
npx vitest run --project playground
```

7. Когда пользователь выбрал вариант — перенести его в `packages/web` (компоненты/страницы и `router.tsx`, реальные методы `ApiClient` в `packages/protocol` + реализация в `agent`), добавить сценарий проверки в дашборд и удалить временную папку прототипа.
