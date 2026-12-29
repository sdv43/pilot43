import type {
  AppSettings,
  Chat,
  McpServer,
  MessageRun,
  ModelProviderModel,
  ModelTool,
  OllamaModelProvider,
  OpenAIModelProvider,
  OpenRouterModelProvider,
  Prompt,
  Skill,
  Workspace,
} from "@pilot43/protocol"

import {
  builtinSkill,
  chats,
  mcpServers,
  messageRuns,
  models,
  prompts,
  providers,
  skills,
  tools,
  workspaces,
} from "@pilot43/web/testing/seed"

export type AnyModelProvider =
  OllamaModelProvider | OpenAIModelProvider | OpenRouterModelProvider

export interface MockSeed {
  appSettings: AppSettings
  chats: Chat[]
  messageRuns: Record<string, MessageRun[]>
  mcpServers: McpServer[]
  models: Record<string, ModelProviderModel[]>
  prompts: Prompt[]
  providers: AnyModelProvider[]
  skills: Skill[]
  tools: ModelTool[]
  workspaces: Workspace[]
}

export function createDefaultSeed(): MockSeed {
  const appSettings: AppSettings = { id: "app", mcpServers: [...mcpServers] }
  return structuredClone({
    appSettings,
    chats,
    messageRuns,
    mcpServers,
    models,
    prompts,
    providers,
    skills: [...skills, builtinSkill],
    tools,
    workspaces,
  })
}
