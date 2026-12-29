import { builtinSkill } from "@pilot43/web/testing/seed"

import type { ScenarioDefinition } from "../types"

export const skillsScenarios: ScenarioDefinition[] = [
  {
    id: "skills-list",
    title: "Скиллы — список",
    description: "Пользовательские и встроенные скиллы.",
    group: "skills",
    kind: "app",
    route: "/settings/skills",
    tags: ["skills"],
    readyTestId: "new-skill",
  },
  {
    id: "skills-new",
    title: "Добавление скилла",
    description: "Пустая форма нового скилла с импортом SKILL.md.",
    group: "skills",
    kind: "app",
    route: "/settings/skills/new",
    readyTestId: "skill-name-input",
  },
  {
    id: "skills-edit",
    title: "Редактирование скилла",
    description: "Инструкции release-notes в Markdown.",
    group: "skills",
    kind: "app",
    route: "/settings/skills/s-release-notes",
    readyTestId: "skill-name-input",
  },
  {
    id: "skills-delete",
    title: "Удаление скилла",
    description: "Подтверждение удаления с пояснением последствий.",
    group: "skills",
    kind: "app",
    route: "/settings/skills/s-release-notes",
    tags: ["dialog", "danger"],
    readyTestId: "skill-name-input",
    setup: async (ctx) => {
      await ctx.clickRole("button", "Delete")
      await ctx.waitForRole("dialog")
      await ctx.sleep(80)
    },
  },
  {
    id: "skills-builtin",
    title: "Встроенный скилл",
    description: "Read-only просмотр встроенного skill-creator.",
    group: "skills",
    kind: "app",
    route: `/settings/skills/${builtinSkill.id}`,
    tags: ["builtin"],
    readyTestId: "builtin-skill-banner",
  },
  {
    id: "skills-validation",
    title: "Ошибки валидации",
    description: "Некорректное имя скилла с точками и пробелами.",
    group: "skills",
    kind: "app",
    route: "/settings/skills/new",
    tags: ["error", "validation"],
    readyTestId: "skill-name-input",
    setup: async (ctx) => {
      await ctx.fillTestId("skill-name-input", "Release Notes!")
      await ctx.clickTestId("skill-save")
      await ctx.sleep(200)
    },
  },
  {
    id: "skills-import-error",
    title: "Ошибка импорта файла",
    description: "Загружен обычный текст вместо SKILL.md с front matter.",
    group: "skills",
    kind: "app",
    route: "/settings/skills/new",
    tags: ["error", "import"],
    readyTestId: "skill-file-input",
    setup: async (ctx) => {
      const file = new File(["plain notes without front matter"], "notes.md", {
        type: "text/markdown",
      })
      await ctx.setInputFile("skill-file-input", file)
      await ctx.waitForTestId("skill-import-error")
    },
  },
  {
    id: "skills-empty",
    title: "Пока нет своих скиллов",
    description:
      "Пустой список пользовательских скиллов, остаётся только встроенный.",
    group: "skills",
    kind: "app",
    route: "/settings/skills",
    tags: ["empty"],
    readyTestId: "new-skill",
    overrides: {
      skillGet: () => Promise.resolve([builtinSkill]),
    },
  },
]
