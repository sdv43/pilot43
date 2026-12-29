import type { ScenarioDefinition } from "../../shared/types"

export function addStatePrompt(options: {
  root: ScenarioDefinition
  target: ScenarioDefinition
  subgroup?: string
}): string {
  const { root, subgroup, target } = options
  const branchSubgroup = subgroup ?? target.subgroup

  return [
    `Добавь в playground (@pilot43/playground) новое внутреннее состояние экрана для ветки «${root.title}».`,
    "",
    `Родительский сценарий (основной экран): \`${root.id}\` (файл в \`packages/playground/src/shared/scenarios/\`, роут \`${root.route ?? root.reportSection ?? ""}\`).`,
    `Основа по мокам и роуту: сценарий \`${target.id}\` («${target.title}»).`,
    `Требуемое состояние: <ОПИШИ СОСТОЯНИЕ: данные мока, открытые меню/диалоги, ошибка, ввод в поле>`,
    branchSubgroup
      ? `Подгруппа в дереве (\`subgroup\`): «${branchSubgroup}»`
      : "Подгруппа `subgroup`: подбери короткое осмысленное название (например «Ошибки», «Меню и вложения») — существующие подгруппы ветки смотри в `packages/playground/src/shared/scenarios/hierarchy.ts`.",
    "",
    "Правила:",
    `- Сценарий добавляется в подходящий файл \`packages/playground/src/shared/scenarios/<group>.ts\` с явными полями \`parent: "${root.id}"\` и \`subgroup\` — тогда он автоматически появится в ветке дерева и в схеме состояний.`,
    "- Для открытых меню/диалогов используй `setup: async (ctx) => { ... }` (`ctx.clickTestId`, `ctx.clickRole`, `ctx.fillTestId`, `ctx.waitForTestId`, `ctx.sleep`). Обязательно выставь `readyTestId` основного экрана.",
    "- Моки данных передавай через `seed`, `overrides`, `pending` — не пиши отдельную вёрстку экрана.",
    "- Новое состояние должно быть детерминированным: без слепых кликов по несуществующим элементам (клики уже ждут enabled-элемент до 4с).",
    "",
    "Проверки после добавления:",
    "npx tsc -p packages/playground/tsconfig.json --noEmit && npx eslint packages/playground/src/shared/scenarios",
    "Затем открой в дашборде новый узел дерева и убедись, что индикатор превью зелёный (`Готово`).",
  ].join("\n")
}
