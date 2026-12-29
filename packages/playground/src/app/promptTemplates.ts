import type { PrototypeDefinition } from "../shared/types"

const rulesBlock = [
  "Правила дизайна и кода:",
  "- Все переиспользуемые элементы бери из `@pilot43/web/components` (`Button`, `IconButton`, `Badge`, `Input`, `Textarea`, `Select`, `Checkbox`, `Toggle`, `SegmentedControl`, `Dialog`, `Field`, `Spoiler`, `Loader` и т.д.). Не рисуй копии этих компонентов.",
  "- Цвета, отступы, радиусы, шрифты, тени — ТОЛЬКО через CSS-переменные из `@pilot43/web/styles.css` (`var(--bg-canvas)`, `var(--text-primary)`, `var(--accent-default)`, `var(--space-*)`, `var(--radius-*)`, `var(--font-*)`). Стили в `*.module.css`, без Tailwind и без инлайн-цветов.",
  "- Иконки — `lucide-react`. Никаких `chrome.*` и импортов из `@pilot43/chrome-ext`.",
  "- Варианты должны отличаться ПОДХОДОМ к UX (например: модалка vs inline-панель vs выделенная страница/секция), а не мелкими правками стиля.",
  "- Каждый вариант должен быть интерактивным локально (`useState` для раскрытия, табов, выбора) и корректно работать на ширине 400px в высоту 720px (для сайдпанели).",
].join("\n")

export function newPrototypePrompt(): string {
  return [
    "Создай в репозитории Pilot43 новый UI-прототип фичи для пакета `packages/playground` в **3 разных вариантах интерфейса**, чтобы я выбрал лучший.",
    "",
    "Фича: <ОПИШИ ФИЧУ>",
    "",
    "Где создать: папка `packages/playground/src/prototypes/<slug>/` (slug в kebab-case), структура:",
    "- `index.ts` — `export default definePrototype({ id, title, description, width: 400, height: 720, states, variants })` (импортируй `definePrototype` из `../../shared/types`).",
    "- `option-a/OptionA.tsx` + `option-a.module.css`, `option-b/...`, `option-c/...` — по одному компоненту на вариант (принимает `{ stateId }: PrototypeComponentProps` из `../../shared/types`). В файлах с компонентами экспортируй только компоненты.",
    "- `states` должны покрывать минимум: обычное состояние, пустое состояние, загрузка/обработка, ошибка или краевой случай. Варианты отображают соответствующий вид по `stateId`.",
    "",
    rulesBlock,
    "",
    'После создания проверь: `npx tsc -p packages/playground/tsconfig.json --noEmit`, `npx eslint packages/playground/src`, `npx stylelint "packages/playground/**/*.css"` и `npm run check-unused-css`. В конце открой `http://localhost:5174/#/prototypes/<slug>` и кратко сравни варианты.',
  ].join("\n")
}

export function refinePrototypePrompt(prototype: PrototypeDefinition): string {
  return [
    `В пакете \`packages/playground\` открой прототип \`${prototype.id}\` (\`packages/playground/src/prototypes/${prototype.id}/index.ts\`, название «${prototype.title}»).`,
    "Задача: <ЧТО ДОРАБОТАТЬ ИЛИ КАКОЙ ВАРИАНТ ВЫБРАН>",
    "",
    "Если я выбрал вариант — перенеси его в `packages/web` (страница/компонент в стиле существующих модулей `@pilot43/web`, реальные роуты/запросы при необходимости), удали временную папку прототипа и проверь сборку `npm run build`.",
    "Если я прошу доработку вариантов — меняй только прототип в `packages/playground`, сохраняя общие состояния для всех вариантов.",
    "",
    rulesBlock,
  ].join("\n")
}
