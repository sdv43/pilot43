import type { ScenarioDefinition } from "../types"

export const settingsScenarios: ScenarioDefinition[] = [
  {
    id: "settings-general",
    title: "General",
    description: "Тема, суммаризация истории, хранение чатов и сброс данных.",
    group: "settings",
    kind: "app",
    route: "/settings/general",
    readyTestId: "theme-select",
  },
  {
    id: "settings-providers",
    title: "Providers — список",
    description: "Подключённые модельные провайдеры.",
    group: "settings",
    kind: "app",
    route: "/settings/providers",
    tags: ["providers"],
  },
  {
    id: "settings-provider-new",
    title: "Новый провайдер",
    description: "Форма подключения OpenAI, OpenRouter или Ollama.",
    group: "settings",
    kind: "app",
    route: "/settings/providers/new",
    readyTestId: "provider-name-input",
  },
  {
    id: "settings-provider-edit",
    title: "Редактирование провайдера",
    description: "Ключ API, модели, уровни рассуждения и контекстное окно.",
    group: "settings",
    kind: "app",
    route: "/settings/providers/p1",
    readyTestId: "provider-api-key-input",
  },
  {
    id: "settings-provider-models",
    title: "Модели и уровни рассуждения",
    description: "Карточка моделей прокручена к деталям reasoning-уровней.",
    group: "settings",
    kind: "app",
    route: "/settings/providers/p1",
    readyTestId: "provider-api-key-input",
    setup: async (ctx) => {
      await ctx.waitForTestId("provider-api-key-input")
      await ctx.sleep(250)
      const levelRow = ctx.document.querySelector(
        '[data-testid="model-levels-row"]',
      )
      levelRow?.scrollIntoView({ block: "start" })
      await ctx.sleep(100)
    },
  },
  {
    id: "settings-provider-check-ok",
    title: "Проверка подключения — успех",
    description: "Успешный ответ Test connection для OpenAI.",
    group: "settings",
    kind: "app",
    route: "/settings/providers/new",
    tags: ["providers", "success"],
    readyTestId: "provider-test",
    setup: async (ctx) => {
      await ctx.fillTestId(
        "provider-api-key-input",
        "sk-playground-test-key-123",
      )
      await ctx.clickTestId("provider-test")
      await ctx.sleep(600)
    },
  },
  {
    id: "settings-provider-check-fail",
    title: "Проверка подключения — ошибка",
    description: "Ollama недоступен: показан результат ошибки подключения.",
    group: "settings",
    kind: "app",
    route: "/settings/providers/new",
    tags: ["providers", "error"],
    readyTestId: "provider-test",
    setup: async (ctx) => {
      await ctx.clickTestId("provider-type-ollama")
      await ctx.sleep(100)
      await ctx.clickTestId("provider-test")
      await ctx.sleep(500)
    },
  },
  {
    id: "settings-mcp",
    title: "MCP-серверы — список",
    description: "Настроенные MCP-серверы и статус подключения.",
    group: "settings",
    kind: "app",
    route: "/settings/mcp",
  },
  {
    id: "settings-mcp-new",
    title: "Новый MCP-сервер",
    description: "URL, заголовки и проверка соединения.",
    group: "settings",
    kind: "app",
    route: "/settings/mcp/new",
    readyTestId: "mcp-server-name-input",
  },
  {
    id: "settings-mcp-edit",
    title: "Редактирование MCP-сервера",
    description: "Настройки GitHub MCP и список инструментов сервера.",
    group: "settings",
    kind: "app",
    route: "/settings/mcp/github",
    readyTestId: "mcp-server-url-input",
  },
  {
    id: "settings-mcp-test-fail",
    title: "MCP — сервер недоступен",
    description: "Ошибка при проверке соединения с MCP-сервером.",
    group: "settings",
    kind: "app",
    route: "/settings/mcp/github",
    tags: ["error"],
    readyTestId: "mcp-server-test",
    overrides: {
      mcpServerToolsGet: () =>
        Promise.reject(
          new Error("fetch failed: connect ECONNREFUSED 127.0.0.1:443"),
        ),
    },
    setup: async (ctx) => {
      await ctx.clickTestId("mcp-server-test")
      await ctx.sleep(500)
    },
  },
  {
    id: "settings-prompts",
    title: "Промпты — список",
    description: "Пользовательские slash-промпты.",
    group: "settings",
    kind: "app",
    route: "/settings/prompts",
  },
  {
    id: "settings-prompt-edit",
    title: "Редактирование промпта",
    description: "Название, текст и параметры прикрепления страницы.",
    group: "settings",
    kind: "app",
    route: "/settings/prompts/p1",
  },
  {
    id: "settings-delete-dialog",
    title: "Подтверждение удаления данных",
    description: "Диалог с вводом DELETE перед очисткой хранилища.",
    group: "settings",
    kind: "app",
    route: "/settings/general",
    tags: ["dialog", "danger"],
    readyTestId: "delete-all-data",
    setup: async (ctx) => {
      await ctx.clickTestId("delete-all-data")
      await ctx.waitForTestId("confirm-dialog-input")
    },
  },
  {
    id: "settings-toasts",
    title: "Тосты — успех и ошибка",
    description: "Одновременные уведомления об успехе и сбое сохранения.",
    group: "settings",
    kind: "app",
    route: "/settings/general",
    tags: ["toast"],
    readyTestId: "chat-retention-select",
    overrides: {
      appSettingsUpdate: () =>
        Promise.reject(
          new Error("storage quota exceeded. Free up space and try again."),
        ),
    },
    setup: async (ctx) => {
      try {
        Object.defineProperty(ctx.window.navigator, "clipboard", {
          configurable: true,
          value: { writeText: () => Promise.resolve() },
        })
      } catch {
        // Clipboard is optional for toast previews.
      }
      ctx.window.location.hash = "/w/w1/c/c1"
      await ctx.sleep(350)
      const copyButton = ctx.document.querySelector(
        'button[aria-label="Copy message"]',
      )
      if (copyButton) ctx.click(copyButton)
      ctx.window.location.hash = "/settings/general"
      await ctx.sleep(300)
      await ctx.clickTestId("delete-all-data")
      await ctx.fillTestId("confirm-dialog-input", "DELETE")
      await ctx.clickTestId("confirm-dialog-confirm")
      await ctx.sleep(150)
      ctx.window.location.hash = "/settings/general"
      await ctx.sleep(250)
      await ctx.selectTestId("chat-retention-select", "90")
      await ctx.sleep(450)
    },
  },
  {
    id: "settings-narrow-provider",
    title: "Выбор провайдера (320px)",
    description: "Компактный выбор типа провайдера в узком сайдбаре.",
    group: "settings",
    kind: "app",
    route: "/settings/providers/new",
    width: 320,
    tags: ["narrow"],
    readyTestId: "provider-name-input",
  },
  {
    id: "settings-load-error",
    title: "Ошибка загрузки настроек",
    description: "Сбой `appSettingsGet` — экран ошибки ErrorBoundary.",
    group: "settings",
    kind: "app",
    route: "/settings/general",
    tags: ["error"],
    overrides: {
      appSettingsGet: () =>
        Promise.reject(new Error("Failed to load settings from storage")),
    },
  },
]
