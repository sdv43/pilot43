import type { MessageRun } from "@pilot43/protocol"

import { chats, messageRuns } from "@pilot43/web/testing/seed"

import type { ScenarioDefinition } from "../types"

const now = Date.now()

const streamingRun: MessageRun = {
  assistantMessages: [
    {
      content:
        "Searching open issues labelled `pricing` in **acme/web** and grouping them by theme…",
      createdAt: now - 4_000,
      id: "am-stream-live",
      messageRunId: "mr-stream-live",
      role: "assistant",
      thoughts:
        "The user wants a deeper breakdown. Search open pricing issues first, then cluster by theme.",
      tools: [
        {
          args: { query: "is:open label:pricing", repo: "acme/web" },
          id: "t-stream-live",
          name: "mcp__github__search_issues",
          result: null,
          startedAt: now - 2_000,
          status: "running",
        },
      ],
    },
  ],
  chatId: "c1",
  createdAt: now - 8_000,
  error: null,
  id: "mr-stream-live",
  modelMeta: {
    name: "gpt-5",
    provider: "p1",
    settings: { reasoningEffort: "medium" },
  },
  startedAt: now - 8_000,
  status: "running",
  updatedAt: now,
  userMessage: {
    attachments: [],
    content: "Dig deeper into the pricing complaints and group them by theme",
    createdAt: now - 8_000,
    id: "um-stream-live",
    messageRunId: "mr-stream-live",
    role: "user",
  },
}

const failedRun: MessageRun = {
  assistantMessages: [
    {
      content: "I ran into an error while talking to the model provider.",
      createdAt: now - 60_000,
      id: "am-failed",
      messageRunId: "mr-failed",
      role: "assistant",
      tools: [],
    },
  ],
  chatId: "c1",
  createdAt: now - 62_000,
  error:
    "OpenAI API error (401): Incorrect API key provided. Check your key in Settings → Providers.",
  id: "mr-failed",
  modelMeta: { name: "gpt-5", provider: "p1", settings: {} },
  status: "failed",
  updatedAt: now - 60_000,
  userMessage: {
    attachments: [],
    content: "Summarise the pricing page again",
    createdAt: now - 62_000,
    id: "um-failed",
    messageRunId: "mr-failed",
    role: "user",
  },
}

export const chatScenarios: ScenarioDefinition[] = [
  {
    id: "chat-conversation",
    title: "Диалог с инструментами",
    description: "Обычный диалог: рассуждения, вызовы инструментов и ответ.",
    group: "chat",
    kind: "app",
    route: "/w/w1/c/c1",
    tags: ["main"],
    readyTestId: "message-run",
  },
  {
    id: "chat-new",
    title: "Новый пустой чат",
    description: "Пустое состояние с предложениями и выбранным воркспейсом.",
    group: "chat",
    kind: "app",
    route: "/w/w1",
    readyTestId: "empty-chat",
  },
  {
    id: "chat-welcome",
    title: "Приветственный экран",
    description: "Первый запуск без воркспейсов и провайдеров.",
    group: "chat",
    kind: "app",
    route: "/",
    seed: { workspaces: [], chats: [], providers: [] },
    store: { lastSelectedWorkspaceId: null },
    tags: ["empty", "onboarding"],
  },
  {
    id: "chat-streaming",
    title: "Генерация ответа (стриминг)",
    description: "Запущенный инструмент, потоковый текст и кнопка остановки.",
    group: "chat",
    kind: "app",
    route: "/w/w1/c/c1",
    tags: ["streaming", "running"],
    readyTestId: "message-run",
    seed: {
      chats: chats.map((chat) =>
        chat.id === "c1" ? { ...chat, isGenerating: true } : chat,
      ),
      messageRuns: {
        ...messageRuns,
        c1: [...(messageRuns.c1 ?? []), streamingRun],
      },
    },
  },
  {
    id: "chat-tool-approval",
    title: "Подтверждение инструмента",
    description: "Агент просит разрешение на комментарий в GitHub.",
    group: "chat",
    kind: "app",
    route: "/w/w1/c/c4",
    tags: ["approval", "awaiting_input"],
    readyTestId: "tool-approval",
  },
  {
    id: "chat-followup",
    title: "Вопросы модели",
    description: "Форма уточняющих вопросов перед релизом.",
    group: "chat",
    kind: "app",
    route: "/w/w1/c/c5",
    tags: ["followup", "awaiting_input"],
    readyTestId: "followup-question",
  },
  {
    id: "chat-rate-limit",
    title: "Лимит API и ошибка MCP",
    description:
      "Сгенерированный файл, упавший инструмент и предложение продолжить.",
    group: "chat",
    kind: "app",
    route: "/w/w1/c/c3",
    tags: ["error", "awaiting_input"],
    readyTestId: "message-run",
  },
  {
    id: "chat-failed",
    title: "Ошибка запуска (401)",
    description:
      "Неудачный запуск к модели с возможностью повторить или продолжить.",
    group: "chat",
    kind: "app",
    route: "/w/w1/c/c1",
    tags: ["error", "failed"],
    readyTestId: "message-run",
    seed: {
      messageRuns: {
        ...messageRuns,
        c1: [...(messageRuns.c1 ?? []), failedRun],
      },
    },
  },
  {
    id: "chat-workspace-menu",
    title: "Меню воркспейсов",
    description: "Открытый переключатель рабочих пространств в шапке.",
    group: "chat",
    kind: "app",
    route: "/w/w1/c/c1",
    tags: ["menu"],
    readyTestId: "message-run",
    setup: async (ctx) => {
      await ctx.clickTestId("workspace-switcher")
      await ctx.waitForRole("menu", "Workspaces")
    },
  },
  {
    id: "chat-model-menu",
    title: "Выбор модели",
    description: "Меню моделей с группами провайдеров и избранным.",
    group: "chat",
    kind: "app",
    route: "/w/w1/c/c1",
    tags: ["menu", "model"],
    readyTestId: "message-run",
    store: { favoriteModelIds: ["p1::gpt-5"] },
    setup: async (ctx) => {
      await ctx.clickRole("button", "Select model")
      await ctx.waitForRole("menu", "Models")
    },
  },
  {
    id: "chat-tools-menu",
    title: "Меню инструментов",
    description: "Включение встроенных инструментов и MCP в чате.",
    group: "chat",
    kind: "app",
    route: "/w/w1/c/c1",
    tags: ["menu", "tools"],
    readyTestId: "message-run",
    setup: async (ctx) => {
      await ctx.clickRole("button", "Tools")
      await ctx.sleep(150)
    },
  },
  {
    id: "chat-attach-menu",
    title: "Меню вложений",
    description: "Вкладки страницы, текст файла и другие способы прикрепления.",
    group: "chat",
    kind: "app",
    route: "/w/w1/c/c1",
    tags: ["menu", "attach"],
    readyTestId: "message-run",
    setup: async (ctx) => {
      await ctx.clickRole("button", "Attach files")
      await ctx.sleep(150)
    },
  },
  {
    id: "chat-prompt-menu",
    title: "Slash-команды (`/`)",
    description: "Подсказка промптов при вводе косой черты в редакторе.",
    group: "chat",
    kind: "app",
    route: "/w/w1/c/c1",
    tags: ["menu", "prompt"],
    readyTestId: "message-run",
    setup: async (ctx) => {
      await ctx.fillTestId("message-editor", "/")
      await ctx.sleep(180)
    },
  },
  {
    id: "chat-steps-open",
    title: "Шаги агента развёрнуты",
    description: "Раскрытая сводка шагов рассуждения и вызовов инструментов.",
    group: "chat",
    kind: "app",
    route: "/w/w1/c/c1",
    tags: ["steps"],
    readyTestId: "message-run",
    setup: async (ctx) => {
      await ctx.clickTestId("agent-steps-summary")
      await ctx.sleep(120)
    },
  },
  {
    id: "chat-tool-details",
    title: "Детали вызова инструмента",
    description: "Диалог с аргументами и результатом конкретного вызова.",
    group: "chat",
    kind: "app",
    route: "/w/w1/c/c1",
    tags: ["dialog", "steps"],
    readyTestId: "message-run",
    setup: async (ctx) => {
      await ctx.clickTestId("agent-steps-summary")
      await ctx.sleep(100)
      await ctx.clickTestId("assistant-tool", 0)
      await ctx.waitForTestId("tool-call-details")
    },
  },
  {
    id: "chat-todo-list",
    title: "Список задач (план)",
    description: "Открытый todo-лист чата над полем ввода.",
    group: "chat",
    kind: "app",
    route: "/w/w1/c/c4",
    tags: ["todo"],
    readyTestId: "todo-list-trigger",
    setup: async (ctx) => {
      await ctx.clickTestId("todo-list-trigger")
      await ctx.waitForTestId("todo-list-item")
    },
  },
  {
    id: "chat-attachment-preview",
    title: "Превью вложения",
    description: "Диалог предпросмотра содержимого прикреплённой вкладки.",
    group: "chat",
    kind: "app",
    route: "/w/w1/c/c4",
    tags: ["dialog", "attach"],
    readyTestId: "message-editor",
    setup: async (ctx) => {
      await ctx.clickRole("button", "Attach files")
      await ctx.sleep(120)
      await ctx.clickTestId("attach-menu-tab", 0)
      await ctx.clickTestId("attach-menu-attach-tabs")
      await ctx.sleep(120)
      const badge = await ctx.waitForTestId("attachment-badge")
      const button = badge.querySelector("button")
      if (button) ctx.click(button)
      await ctx.waitForTestId("attachment-preview")
    },
  },
  {
    id: "chat-generated-file",
    title: "Скачивание сгенерированного файла",
    description: "Карточка файла, созданного моделью в ответе.",
    group: "chat",
    kind: "app",
    route: "/w/w1/c/c3",
    tags: ["file"],
    readyTestId: "generated-file-card",
  },
  {
    id: "chat-history",
    title: "История чатов",
    description: "Список чатов воркспейса с закреплёнными.",
    group: "chat",
    kind: "app",
    route: "/w/w1/history",
    tags: ["history"],
    setup: async (ctx) => {
      await ctx.waitForText("Pricing issues triage")
    },
  },
  {
    id: "chat-narrow",
    title: "Диалог в узкой панели (320px)",
    description: "Проверка вёрстки панели минимальной ширины.",
    group: "chat",
    kind: "app",
    route: "/w/w1/c/c1",
    width: 320,
    tags: ["narrow"],
    readyTestId: "message-run",
  },
]
