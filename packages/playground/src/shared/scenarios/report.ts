import { makeReportSummary } from "@pilot43/web/testing/context-report-fixtures"

import type { ScenarioDefinition } from "../types"

const reportBase = {
  group: "report" as const,
  kind: "report" as const,
  width: 1200,
  height: 720,
}

export const reportScenarios: ScenarioDefinition[] = [
  {
    ...reportBase,
    id: "report-overview",
    title: "Обзор окна контекста",
    description: "Полоса окна, таблица категорий и доли потребления.",
    reportSection: "overview",
    readyTestId: "overview-window-card",
  },
  {
    ...reportBase,
    id: "report-system-raw",
    title: "Системный промпт — текст",
    description: "Полный текст системного промпта одним блоком.",
    reportSection: "system",
    readyTestId: "system-section",
  },
  {
    ...reportBase,
    id: "report-system-sources",
    title: "Системный промпт — источники",
    description:
      "Разбивка системного промпта на базовый, workspace и MCP-источники.",
    reportSection: "system",
    tags: ["sources"],
    readyTestId: "system-section",
    setup: async (ctx) => {
      await ctx.clickRole("radio", "By source")
      await ctx.sleep(150)
    },
  },
  {
    ...reportBase,
    id: "report-source-detail",
    title: "Источник промпта — MCP github",
    description: "Отдельный источник с метаданными и текстом инструкций.",
    reportSection: "system/tool:mcp__github",
    tags: ["sources"],
    readyTestId: "system-source-section",
  },
  {
    ...reportBase,
    id: "report-tool-results",
    title: "Результаты инструментов",
    description: "Сокращённые и полные ответы вызовов инструментов.",
    reportSection: "tool-results",
    readyTestId: "tool-results-section",
  },
  {
    ...reportBase,
    id: "report-tools",
    title: "Схемы инструментов",
    description: "Описания и JSON-схемы доступных модели инструментов.",
    reportSection: "tools",
    readyTestId: "tools-section",
  },
  {
    ...reportBase,
    id: "report-messages",
    title: "Сообщения диалога",
    description: "История сообщений с фильтрами и ролями.",
    reportSection: "messages",
    readyTestId: "messages-section",
  },
  {
    ...reportBase,
    id: "report-attachments",
    title: "Вложения в истории",
    description: "Страницы, файлы и выделения, отправленные в чате.",
    reportSection: "attachments",
  },
  {
    ...reportBase,
    id: "report-images",
    title: "Изображения",
    description: "Прикреплённые и полученные от инструментов изображения.",
    reportSection: "images",
  },
  {
    ...reportBase,
    id: "report-draft",
    title: "Черновик в композере",
    description: "Текущий несохранённый текст и вложения из поля ввода.",
    reportSection: "draft",
  },
  {
    ...reportBase,
    id: "report-high-usage",
    title: "Высокое заполнение (92%)",
    description: "Предупреждение о приближении к лимиту окна контекста.",
    reportSection: "overview",
    tags: ["warning"],
    readyTestId: "overview-window-card",
    overrides: {
      chatContextBreakdownGet: () =>
        Promise.resolve(
          makeReportSummary({
            compactionThreshold: 0.8,
            freeTokens: 16_000,
            isHigh: true,
            percentOfWindow: 92,
            totalTokens: 184_000,
            windowUsedShare: 0.92,
          }),
        ),
    },
  },
  {
    ...reportBase,
    id: "report-loading",
    title: "Скелетон загрузки",
    description: "Сводка контекста загружается — показаны плейсхолдеры.",
    reportSection: "overview",
    tags: ["loading"],
    pending: ["chatContextBreakdownGet"],
  },
  {
    ...reportBase,
    id: "report-error",
    title: "Ошибка расчёта контекста",
    description: "Бэкенд не смог посчитать токены сессии.",
    reportSection: "overview",
    tags: ["error"],
    overrides: {
      chatContextBreakdownGet: () =>
        Promise.reject(
          new Error("Failed to estimate context tokens: provider timeout"),
        ),
    },
  },
  {
    ...reportBase,
    id: "report-narrow",
    title: "Узкое окно отчёта",
    description: "Адаптивная навигация при ширине 640px.",
    reportSection: "overview",
    width: 640,
    tags: ["narrow"],
    readyTestId: "overview-window-card",
  },
]
