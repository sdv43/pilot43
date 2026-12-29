import type { LucideIcon } from "lucide-react"

import {
  FileTextIcon,
  GlobeIcon,
  StickyNoteIcon,
  TextCursorIcon,
} from "lucide-react"

export type ItemKind = "file" | "note" | "selection" | "tab"

export interface ContextItem {
  id: string
  kind: ItemKind
  title: string
  subtitle: string
  tokens: number
  snippet: string
}

export interface ContextScenarioData {
  items: ContextItem[]
  budgetPercent: number
  warning?: string
}

export const itemIcons: Record<ItemKind, LucideIcon> = {
  file: FileTextIcon,
  note: StickyNoteIcon,
  selection: TextCursorIcon,
  tab: GlobeIcon,
}

export const kindLabels: Record<ItemKind, string> = {
  file: "Файлы",
  note: "Заметки",
  selection: "Выделенное",
  tab: "Вкладки",
}

const defaultItems: ContextItem[] = [
  {
    id: "tab-linear",
    kind: "tab",
    title: "Q3 roadmap — Linear",
    subtitle: "linear.app/acme/roadmap/q3",
    tokens: 4200,
    snippet:
      "Q3 roadmap\n\n1. Chunked export for large frames\n2. Public pricing page refresh\n3. Self-serve SSO for Team plan…",
  },
  {
    id: "tab-pricing",
    kind: "tab",
    title: "Pricing — Pilot43",
    subtitle: "pilot43.example.com/pricing",
    tokens: 2800,
    snippet:
      "Pricing\n\nFree — $0 forever\nPro — $12 / seat / month\nTeam — $29 / seat / month…",
  },
  {
    id: "sel-note",
    kind: "selection",
    title: "Выделенный текст на странице",
    subtitle: "240 символов",
    tokens: 310,
    snippet:
      "«Enterprise customers get custom context windows and dedicated model routing…»",
  },
  {
    id: "file-brief",
    kind: "file",
    title: "pricing-brief.md",
    subtitle: "Markdown · 6.1 KB",
    tokens: 1640,
    snippet:
      "# Pricing brief\n\nCompare per-seat pricing tiers and draft a short positioning note for sales.",
  },
]

function extraOverflowItems(): ContextItem[] {
  const titles = [
    "Competitor matrix Q3 — Google Sheets",
    "RFC-42: Context compaction and caching",
    "GitHub — issue #482 Usage tiers",
    "Design review notes — Notion",
    "Customer interview #14 transcript",
  ]
  return titles.map((title, index) => ({
    id: `extra-${index}`,
    kind: index % 2 === 0 ? "tab" : "note",
    subtitle: `example.com/workspace/${index}`,
    title,
    tokens: 3200 + index * 850,
    snippet: `${title}\n\nDetailed page content attached as context for the model request.`,
  }))
}

export function scenarioDataFor(stateId: string): ContextScenarioData {
  switch (stateId) {
    case "empty":
      return { budgetPercent: 11, items: [] }
    case "overflow": {
      const items = [...defaultItems, ...extraOverflowItems()]
      return {
        budgetPercent: 68,
        items,
        warning:
          "Много источников — проверьте, какие действительно нужны модели.",
      }
    }
    case "budget":
      return {
        budgetPercent: 89,
        items: defaultItems.map((item) => ({
          ...item,
          tokens: item.tokens * 9,
          snippet: item.snippet,
        })),
        warning: "89% окна контекста — ранняя история диалога будет сжата.",
      }
    default:
      return { budgetPercent: 34, items: defaultItems }
  }
}

export function formatTokens(value: number): string {
  return value >= 1000 ? `${(value / 1000).toFixed(1)}k` : String(value)
}
