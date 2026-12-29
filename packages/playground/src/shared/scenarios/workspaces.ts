import type { ModelTool } from "@pilot43/protocol"

import type { ScenarioDefinition } from "../types"

const builtinTools: ModelTool[] = [
  "fetch",
  "read_webpage",
  "run_js",
  "generate_file",
].map((name) => ({
  description: `${name} tool for the agent`,
  id: name,
  name,
  shortDescription: `${name} description`,
}))

export const workspaceScenarios: ScenarioDefinition[] = [
  {
    id: "workspaces-list",
    title: "Воркспейсы — список",
    description: "Карточки рабочих пространств с цветами и инструментами.",
    group: "workspaces",
    kind: "app",
    route: "/settings/workspaces",
  },
  {
    id: "workspaces-new",
    title: "Новый воркспейс",
    description: "Название, цвет, системный промпт и настройки.",
    group: "workspaces",
    kind: "app",
    route: "/settings/workspaces/new",
  },
  {
    id: "workspaces-edit",
    title: "Редактирование воркспейса",
    description: "Основная форма воркспейса Product Research.",
    group: "workspaces",
    kind: "app",
    route: "/settings/workspaces/w1",
  },
  {
    id: "workspaces-skills",
    title: "Скиллы воркспейса",
    description: "Выбор скиллов, доступных в конкретном воркспейсе.",
    group: "workspaces",
    kind: "app",
    route: "/settings/workspaces/w1/skills",
  },
  {
    id: "workspaces-mcp",
    title: "MCP и инструменты воркспейса",
    description: "Группы инструментов и серверов, включённые для воркспейса.",
    group: "workspaces",
    kind: "app",
    route: "/settings/workspaces/w1/mcp",
    seed: { tools: builtinTools },
    setup: async (ctx) => {
      await ctx.sleep(250)
    },
  },
  {
    id: "workspaces-permissions",
    title: "Права инструментов развёрнуты",
    description: "Встроенные инструменты с настройками разрешений.",
    group: "workspaces",
    kind: "app",
    route: "/settings/workspaces/w1/mcp",
    tags: ["permissions"],
    seed: { tools: builtinTools },
    setup: async (ctx) => {
      await ctx.sleep(200)
      await ctx.clickRole("button", "Expand Built-in tools")
      await ctx.sleep(200)
    },
  },
  {
    id: "workspaces-permission-menu",
    title: "Меню разрешения инструмента",
    description: "Выпадающий выбор Allow / Ask / Disabled для инструмента.",
    group: "workspaces",
    kind: "app",
    route: "/settings/workspaces/w1/mcp",
    tags: ["permissions", "menu"],
    seed: { tools: builtinTools },
    setup: async (ctx) => {
      await ctx.sleep(200)
      await ctx.clickRole("button", "Expand Built-in tools")
      await ctx.sleep(150)
      const tools = ctx.queryAllTestId("permission-tool")
      const second = tools[1] ?? tools[0]
      const button = second?.querySelector("button")
      if (button) ctx.click(button)
      await ctx.waitForRole("menuitemradio")
      await ctx.sleep(100)
      const group = ctx.document.querySelector(
        '[data-testid="permission-group"]',
      )
      group?.scrollIntoView({ block: "center" })
      await ctx.sleep(60)
    },
  },
]
