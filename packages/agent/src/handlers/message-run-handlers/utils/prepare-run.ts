import type { Chat, Prompt, Skill, Workspace } from "@pilot43/protocol"

import {
  builtinPrompts,
  builtinSkills,
  defaultHistorySummaryThreshold,
  filterSkillsForWorkspace,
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
  const [availableTools, toolInstructions, userSkills] = await untilAborted(
    signal,
    () =>
      Promise.all([
        getEnabledTools(chat, ctx.toolset, { store: ctx.store }),
        getToolInstructions(chat, ctx.toolset, { store: ctx.store }),
        ctx.store.getAllSkills(),
      ]),
  )
  const settings = await ctx.store.getAppSettings()
  const enabledSkills = filterSkillsForWorkspace(
    [...builtinSkills, ...userSkills],
    workspace,
  )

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
      buildSkillsCatalogText(enabledSkills),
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
 * Appends the tool providers' instructions (e.g. MCP server instructions), the
 * enabled skills catalog and the workspace's instructions to the platform
 * system prompt.
 */
export function buildSystemPrompt(
  systemPrompt: string,
  workspaceSystemPrompt: string | undefined,
  toolInstructions: ToolInstructions[] = [],
  skillsCatalogText = "",
): string {
  return buildSystemPromptParts(
    systemPrompt,
    workspaceSystemPrompt,
    toolInstructions,
    skillsCatalogText,
  )
    .map((part) => part.rawText)
    .join("")
}

export interface SystemPromptPart {
  id: string
  innerText: string
  kind: "base" | "skills" | "tool" | "workspace"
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
  skillsCatalogText = "",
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

  const catalog = skillsCatalogText.trim()
  if (catalog) {
    blocks.push({
      id: "skills",
      innerText: catalog,
      kind: "skills",
      source: null,
      wrapperClose: "</available_skills>",
      wrapperOpen: "<available_skills>",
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

/**
 * Inner text of the `<available_skills>` system prompt block: a short usage
 * hint plus `<skill name="...">description</skill>` lines. XML-escaped so a
 * user-authored description cannot break out of the catalog markup.
 */
export function buildSkillsCatalogText(skills: readonly Skill[]): string {
  if (skills.length === 0) {
    return ""
  }

  const lines = [
    "These skills are enabled in this workspace. When a skill applies to the user's request, call the `load_skill` tool with its exact `name` to load its full instructions before following it.",
  ]

  for (const skill of skills) {
    const description = skill.description.replace(/\s+/g, " ").trim()

    lines.push(
      `<skill name="${escapeXml(skill.name)}">${escapeXml(description)}</skill>`,
    )
  }

  return lines.join("\n")
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}
