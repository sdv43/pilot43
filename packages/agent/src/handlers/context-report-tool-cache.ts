import type { Chat, Workspace } from "@pilot43/protocol"

import { builtinSkills, filterSkillsForWorkspace } from "@pilot43/protocol"

import type { AgentContext } from "../context"
import type { Tool, Toolset } from "../tools/types"
import type { SystemPromptPart } from "./message-run-handlers/utils/prepare-run"

import { getEnabledTools, getToolInstructions } from "../tools/runtime"
import { estimateTextTokens } from "./message-run-handlers/utils/history-summary"
import {
  buildSkillsCatalogText,
  buildSystemPromptParts,
  filterToolsForWorkspace,
} from "./message-run-handlers/utils/prepare-run"

const toolResolutionTtlMs = 2_500

interface CacheEntry<T> {
  expiresAt: number
  promise: Promise<T>
}

let cacheByToolset = new WeakMap<Toolset, Map<string, CacheEntry<unknown>>>()

export function resetContextReportToolCache(): void {
  cacheByToolset = new WeakMap()
}

export function estimateToolSchemaTokens(tool: Tool): number {
  return estimateTextTokens(
    JSON.stringify({
      description: tool.definition.description,
      inputSchema: tool.inputSchema,
      name: tool.definition.name,
    }),
  )
}

export interface SystemAndToolsResolution {
  systemAndToolsTokens: number
  systemPrompt: string
  systemPromptParts: SystemPromptPart[]
  systemRawWeight: number
  tools: Tool[]
  toolsRawWeight: number
}

export async function resolveSystemAndTools(
  ctx: AgentContext,
  chat: Chat,
  workspace: undefined | Workspace,
): Promise<SystemAndToolsResolution> {
  const resolveContext = { store: ctx.store }
  const key = JSON.stringify([chat.id, chat.workspaceId, chat.settings.tools])

  const [availableTools, toolInstructions, userSkills] = await Promise.all([
    getCachedResolution(ctx.toolset, `tools:${key}`, () =>
      getEnabledTools(chat, ctx.toolset, resolveContext),
    ),
    getCachedResolution(ctx.toolset, `instructions:${key}`, () =>
      getToolInstructions(chat, ctx.toolset, resolveContext),
    ),
    ctx.store.getAllSkills(),
  ])

  const tools = filterToolsForWorkspace(availableTools, workspace)
  const enabledSkills = filterSkillsForWorkspace(
    [...builtinSkills, ...(userSkills ?? [])],
    workspace,
  )
  const systemPromptParts = buildSystemPromptParts(
    ctx.systemPrompt(),
    workspace?.systemPrompt,
    toolInstructions,
    buildSkillsCatalogText(enabledSkills),
  )
  const systemPrompt = systemPromptParts.map((part) => part.rawText).join("")
  const systemRawWeight = estimateTextTokens(systemPrompt)
  const toolsRawWeight = tools.reduce(
    (total, tool) => total + estimateToolSchemaTokens(tool),
    0,
  )

  return {
    systemAndToolsTokens: systemRawWeight + toolsRawWeight,
    systemPrompt,
    systemPromptParts,
    systemRawWeight,
    tools,
    toolsRawWeight,
  }
}

function getCachedResolution<T>(
  toolset: Toolset,
  key: string,
  load: () => Promise<T>,
): Promise<T> {
  let byKey = cacheByToolset.get(toolset)
  if (!byKey) {
    byKey = new Map()
    cacheByToolset.set(toolset, byKey)
  }
  const cache = byKey

  const existing = cache.get(key)
  if (existing && existing.expiresAt > Date.now()) {
    return existing.promise as Promise<T>
  }

  const promise = load()
  const entry: CacheEntry<T> = {
    expiresAt: Number.POSITIVE_INFINITY,
    promise,
  }
  cache.set(key, entry)

  void promise.then(
    () => {
      if (cache.get(key) === entry) {
        entry.expiresAt = Date.now() + toolResolutionTtlMs
      }
    },
    () => {
      if (cache.get(key) === entry) {
        cache.delete(key)
      }
    },
  )

  return promise
}
