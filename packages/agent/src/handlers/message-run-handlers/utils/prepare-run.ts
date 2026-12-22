import type { Prompt } from "@pilot43/protocol"

import {
  builtinPrompts,
  defaultHistorySummaryThreshold,
  resolveToolPermission,
} from "@pilot43/protocol"

import type { ModelProvider } from "../../../storage"
import type { Tool, ToolInstructions } from "../../../tools/types"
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
    // Tools disabled in the workspace are never offered to the model.
    tools: availableTools.filter(
      (tool) =>
        tool.definition.hidden ||
        resolveToolPermission(
          workspace?.toolPermissions,
          getToolSource(tool),
          tool.definition.name,
        ) !== "disabled",
    ),
  }
}

/**
 * Appends the tool providers' instructions (e.g. MCP server instructions) and
 * then the workspace's instructions to the platform system prompt.
 */
function buildSystemPrompt(
  systemPrompt: string,
  workspaceSystemPrompt: string | undefined,
  toolInstructions: ToolInstructions[] = [],
) {
  const sections = [systemPrompt]

  for (const { source, text } of toolInstructions) {
    sections.push(
      `<tool_instructions source="${source}">\n${text}\n</tool_instructions>`,
    )
  }

  const instructions = workspaceSystemPrompt?.trim()

  if (instructions) {
    sections.push(
      `<workspace_instructions>\n${instructions}\n</workspace_instructions>`,
    )
  }

  return sections.join("\n\n")
}
