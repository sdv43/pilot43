export interface ScenarioHierarchyEntry {
  parent: string
  subgroup: string
}

/**
 * Дерево существующих сценариев: `parent` — основной экран в стандартном состоянии,
 * `subgroup` — смысловая подгруппа внутри его ветки. Новые сценарии могут задавать
 * `parent`/`subgroup` прямо в своём определении — эти значения имеют приоритет.
 */
export const scenarioHierarchy: Record<string, ScenarioHierarchyEntry> = {
  // Чат — основной экран
  "chat-prompt-menu": {
    parent: "chat-conversation",
    subgroup: "Композер и вложения",
  },
  "chat-attach-menu": {
    parent: "chat-conversation",
    subgroup: "Композер и вложения",
  },
  "chat-attachment-preview": {
    parent: "chat-conversation",
    subgroup: "Композер и вложения",
  },
  "chat-streaming": {
    parent: "chat-conversation",
    subgroup: "Генерация и шаги",
  },
  "chat-steps-open": {
    parent: "chat-conversation",
    subgroup: "Генерация и шаги",
  },
  "chat-tool-details": {
    parent: "chat-conversation",
    subgroup: "Генерация и шаги",
  },
  "chat-generated-file": {
    parent: "chat-conversation",
    subgroup: "Генерация и шаги",
  },
  "chat-todo-list": {
    parent: "chat-conversation",
    subgroup: "Генерация и шаги",
  },
  "chat-tool-approval": {
    parent: "chat-conversation",
    subgroup: "Ожидают действия",
  },
  "chat-followup": {
    parent: "chat-conversation",
    subgroup: "Ожидают действия",
  },
  "chat-rate-limit": {
    parent: "chat-conversation",
    subgroup: "Ожидают действия",
  },
  "chat-failed": { parent: "chat-conversation", subgroup: "Ошибки и сбои" },
  "chat-workspace-menu": {
    parent: "chat-conversation",
    subgroup: "Меню шапки и футера",
  },
  "chat-model-menu": {
    parent: "chat-conversation",
    subgroup: "Меню шапки и футера",
  },
  "chat-tools-menu": {
    parent: "chat-conversation",
    subgroup: "Меню шапки и футера",
  },
  "chat-narrow": { parent: "chat-conversation", subgroup: "Ширина панели" },

  // General
  "settings-delete-dialog": {
    parent: "settings-general",
    subgroup: "Диалоги и подтверждения",
  },
  "settings-toasts": {
    parent: "settings-general",
    subgroup: "Уведомления и ошибки",
  },
  "settings-load-error": {
    parent: "settings-general",
    subgroup: "Уведомления и ошибки",
  },

  // Providers
  "settings-provider-new": {
    parent: "settings-providers",
    subgroup: "Новый провайдер",
  },
  "settings-provider-check-ok": {
    parent: "settings-providers",
    subgroup: "Новый провайдер",
  },
  "settings-provider-check-fail": {
    parent: "settings-providers",
    subgroup: "Новый провайдер",
  },
  "settings-narrow-provider": {
    parent: "settings-providers",
    subgroup: "Новый провайдер",
  },
  "settings-provider-edit": {
    parent: "settings-providers",
    subgroup: "Редактирование провайдера",
  },
  "settings-provider-models": {
    parent: "settings-providers",
    subgroup: "Редактирование провайдера",
  },

  // MCP
  "settings-mcp-new": { parent: "settings-mcp", subgroup: "Редактор сервера" },
  "settings-mcp-edit": { parent: "settings-mcp", subgroup: "Редактор сервера" },
  "settings-mcp-test-fail": {
    parent: "settings-mcp",
    subgroup: "Редактор сервера",
  },

  // Prompts
  "settings-prompt-edit": {
    parent: "settings-prompts",
    subgroup: "Редактор промпта",
  },

  // Workspaces
  "workspaces-new": {
    parent: "workspaces-list",
    subgroup: "Создание и настройка",
  },
  "workspaces-edit": {
    parent: "workspaces-list",
    subgroup: "Создание и настройка",
  },
  "workspaces-skills": {
    parent: "workspaces-list",
    subgroup: "Скиллы воркспейса",
  },
  "workspaces-mcp": { parent: "workspaces-list", subgroup: "MCP и права" },
  "workspaces-permissions": {
    parent: "workspaces-list",
    subgroup: "MCP и права",
  },
  "workspaces-permission-menu": {
    parent: "workspaces-list",
    subgroup: "MCP и права",
  },

  // Skills
  "skills-new": { parent: "skills-list", subgroup: "Создание и импорт" },
  "skills-validation": { parent: "skills-list", subgroup: "Создание и импорт" },
  "skills-import-error": {
    parent: "skills-list",
    subgroup: "Создание и импорт",
  },
  "skills-edit": { parent: "skills-list", subgroup: "Редактирование" },
  "skills-delete": { parent: "skills-list", subgroup: "Редактирование" },
  "skills-builtin": { parent: "skills-list", subgroup: "Варианты списка" },
  "skills-empty": { parent: "skills-list", subgroup: "Варианты списка" },

  // Context Report
  "report-high-usage": {
    parent: "report-overview",
    subgroup: "Обзор и заполнение",
  },
  "report-loading": {
    parent: "report-overview",
    subgroup: "Обзор и заполнение",
  },
  "report-error": { parent: "report-overview", subgroup: "Обзор и заполнение" },
  "report-narrow": {
    parent: "report-overview",
    subgroup: "Обзор и заполнение",
  },
  "report-system-raw": {
    parent: "report-overview",
    subgroup: "Системный промпт",
  },
  "report-system-sources": {
    parent: "report-overview",
    subgroup: "Системный промпт",
  },
  "report-source-detail": {
    parent: "report-overview",
    subgroup: "Системный промпт",
  },
  "report-tool-results": {
    parent: "report-overview",
    subgroup: "Разделы контекста",
  },
  "report-tools": { parent: "report-overview", subgroup: "Разделы контекста" },
  "report-messages": {
    parent: "report-overview",
    subgroup: "Разделы контекста",
  },
  "report-attachments": {
    parent: "report-overview",
    subgroup: "Разделы контекста",
  },
  "report-images": { parent: "report-overview", subgroup: "Разделы контекста" },
  "report-draft": { parent: "report-overview", subgroup: "Разделы контекста" },
}
