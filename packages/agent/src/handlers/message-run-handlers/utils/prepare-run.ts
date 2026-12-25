import type { Chat, Prompt, Workspace } from "@pilot43/protocol"

import {
  builtinPrompts,
  defaultHistorySummaryThreshold,
  resolveToolPermission,
} from "@pilot43/protocol"

import type { ModelProvider } from "../../../storage"
import type {
  Tool,
  ToolInstructions,
  ToolResolveContext,
  Toolset,
} from "../../../tools/types"
import type { RunContext } from "./persist-run"

import { createModelAdapter, type ModelAdapter } from "../../../models"
import { getEnabledTools, getToolInstructions } from "../../../tools/runtime"
import { untilAborted } from "../../../tools/until-aborted"
import { resolveModelContextWindow } from "../../model-provider-handlers"
import { getToolSource } from "./user-prompts"

/** What stays the same for every request of a run. */
export interface PreparedRun {
  adapter: ModelAdapter
  /** In tokens, if known. */
  contextWindow?: number
  prompts: Prompt[]
  /** Share of the context window above which the history is compacted. */
  summaryThreshold: number
  systemPrompt: string
  tools: Tool[]
}

/** Resolves the model, tools, prompts and limits a run is generated with. */
export async function prepareRun(
  { chat, ctx, messageRun, signal }: RunContext,
  provider: ModelProvider,
  modelName: string,
): Promise<PreparedRun> {
  const adapter = createModelAdapter(provider, modelName)
  const workspace = await ctx.store.getWorkspaceById(chat.workspaceId)
  // Resolving the tools may connect to MCP servers.
  const [availableTools, toolInstructions] = await untilAborted(signal, () =>
    Promise.all([
      getEnabledTools(chat, ctx.toolset, { store: ctx.store }),
      getToolInstructions(chat, ctx.toolset, { store: ctx.store }),
    ]),
  )
  const settings = await ctx.store.getAppSettings()

  return {
    adapter,
    contextWindow:
      messageRun.modelMeta.contextWindow ??
      resolveModelContextWindow(provider, { id: modelName, name: modelName }),
    prompts: [...builtinPrompts, ...(await ctx.store.getAllPrompts())],
    summaryThreshold:
      (settings.historySummaryThreshold ?? defaultHistorySummaryThreshold) /
      100,
    systemPrompt: buildSystemPrompt(
      ctx.systemPrompt(),
      workspace?.systemPrompt,
      toolInstructions,
    ),
    tools: filterToolsForWorkspace(availableTools, workspace),
  }
}

/** Tools disabled in the workspace are never offered to the model. */
export function filterToolsForWorkspace(
  tools: Tool[],
  workspace: Pick<Workspace, "toolPermissions"> | undefined,
): Tool[] {
  return tools.filter(
    (tool) =>
      tool.definition.hidden ||
      resolveToolPermission(
        workspace?.toolPermissions,
        getToolSource(tool),
        tool.definition.name,
      ) !== "disabled",
  )
}

/** Resolves the tools offered to the model for a chat, workspace filters applied. */
export async function resolveRunTools(
  chat: Chat,
  toolset: Toolset,
  context: ToolResolveContext,
  workspace: Pick<Workspace, "toolPermissions"> | undefined,
): Promise<Tool[]> {
  const availableTools = await getEnabledTools(chat, toolset, context)

  return filterToolsForWorkspace(availableTools, workspace)
}

/**
 * Appends the tool providers' instructions (e.g. MCP server instructions) and
 * then the workspace's instructions to the platform system prompt.
 */
export function buildSystemPrompt(
  systemPrompt: string,
  workspaceSystemPrompt: string | undefined,
  toolInstructions: ToolInstructions[] = [],
): string {
  return buildSystemPromptParts(
    systemPrompt,
    workspaceSystemPrompt,
    toolInstructions,
  )
    .map((part) => part.rawText)
    .join("")
}

export interface SystemPromptPart {
  id: string
  innerText: string
  kind: "base" | "tool" | "workspace"
  rawText: string
  source: null | string
  wrapperClose: null | string
  wrapperOpen: null | string
}

/**
 * Splits `buildSystemPrompt` into its source blocks. Concatenating `rawText` in
 * order reproduces the exact system prompt, separators included.
 */
export function buildSystemPromptParts(
  systemPrompt: string,
  workspaceSystemPrompt: string | undefined,
  toolInstructions: ToolInstructions[] = [],
): SystemPromptPart[] {
  const blocks: Omit<SystemPromptPart, "rawText">[] = [
    {
      id: "base",
      innerText: systemPrompt,
      kind: "base",
      source: null,
      wrapperClose: null,
      wrapperOpen: null,
    },
  ]

  for (const { source, text } of toolInstructions) {
    blocks.push({
      id: `tool:${source}`,
      innerText: text,
      kind: "tool",
      source,
      wrapperClose: "</tool_instructions>",
      wrapperOpen: `<tool_instructions source="${source}">`,
    })
  }

  const instructions = workspaceSystemPrompt?.trim()

  if (instructions) {
    blocks.push({
      id: "workspace",
      innerText: instructions,
      kind: "workspace",
      source: null,
      wrapperClose: "</workspace_instructions>",
      wrapperOpen: "<workspace_instructions>",
    })
  }

  return blocks.map((block, index) => {
    const section =
      block.wrapperOpen && block.wrapperClose
        ? `${block.wrapperOpen}\n${block.innerText}\n${block.wrapperClose}`
        : block.innerText

    return {
      ...block,
      rawText: index < blocks.length - 1 ? `${section}\n\n` : section,
    }
  })
}
