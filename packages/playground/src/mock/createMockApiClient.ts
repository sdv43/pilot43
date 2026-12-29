import type {
  ApiClient,
  ApiNotification,
  ApiNotificationListener,
  AppSettings,
  Chat,
  ContextReportQuery,
  ContextReportSectionKey,
  ContextReportSectionMap,
  ContextReportSummary,
  FollowupAnswer,
  GeneratedFile,
  McpServer,
  MessageRun,
  ModelProviderCheckResult,
  ModelProviderModel,
  ModelRunSettings,
  ModelTool,
  OllamaModelProvider,
  OpenAIModelProvider,
  OpenRouterModelProvider,
  PageContent,
  Prompt,
  Skill,
  Workspace,
} from "@pilot43/protocol"

import {
  formatFollowupAnswers,
  parseToolApprovalAnswer,
} from "@pilot43/protocol"

import type { AnyModelProvider, MockSeed } from "./seed"

import { createMockReportData, resolveReportSummary } from "./report-data"
import { createDefaultSeed } from "./seed"

export interface MockClientOptions {
  seed?: Partial<MockSeed>
  overrides?: Partial<ApiClient>
  pending?: (keyof ApiClient)[]
  latencyMs?: number
  reportSummary?: Partial<ContextReportSummary>
}

export interface MockControls {
  emit: (notification: ApiNotification) => void
  reset: () => void
}

export interface MockClientHandle {
  client: ApiClient
  controls: MockControls
}

type StreamTimer = ReturnType<typeof setInterval>

const mockReplyChunks = [
  "Here's what I found in the current tab and workspace.\n\n",
  "1. **Summary** — the mock backend streams responses just like the real one.\n",
  "2. **Context** — attached pages, skills and MCP tools are simulated in memory.\n",
  "3. **Next step** — promote the chosen prototype into `@pilot43/web` when ready.",
]

function buildProvider(
  input: Pick<AnyModelProvider, "models" | "name" | "settings" | "type">,
  id: string,
): AnyModelProvider {
  const base = {
    id,
    ...(input.models ? { models: input.models } : {}),
    name: input.name,
  }

  if (input.type === "openai") {
    return {
      ...base,
      settings: input.settings as OpenAISettings,
      type: "openai",
    }
  }

  if (input.type === "openrouter") {
    return {
      ...base,
      settings: input.settings as OpenRouterSettings,
      type: "openrouter",
    }
  }

  return {
    ...base,
    settings: input.settings as OllamaSettings,
    type: "ollama",
  }
}

type OllamaSettings = OllamaModelProvider["settings"]
type OpenAISettings = OpenAIModelProvider["settings"]
type OpenRouterSettings = OpenRouterModelProvider["settings"]

function mcpToolsFor(server: McpServer): ModelTool[] {
  if (server.name === "github") {
    return [
      {
        description: "Search issues and pull requests",
        group: "github",
        id: "mcp__github__search_issues",
        name: "mcp__github__search_issues",
        shortDescription: "Search issues",
      },
      {
        description: "Get issue details",
        group: "github",
        id: "mcp__github__get_issue",
        name: "mcp__github__get_issue",
        shortDescription: "Get an issue",
      },
      {
        description: "Post a comment on an issue",
        group: "github",
        id: "mcp__github__add_issue_comment",
        name: "mcp__github__add_issue_comment",
        shortDescription: "Add issue comment",
      },
    ]
  }

  return [
    {
      description: `Search via ${server.name}`,
      group: server.name,
      id: `mcp__${server.name}__search`,
      name: `mcp__${server.name}__search`,
      shortDescription: "Search",
    },
    {
      description: `List items from ${server.name}`,
      group: server.name,
      id: `mcp__${server.name}__list`,
      name: `mcp__${server.name}__list`,
      shortDescription: "List items",
    },
  ]
}

function createPageContent(id: number): PageContent {
  return {
    byline: null,
    content: "",
    dir: null,
    excerpt: null,
    id,
    lang: "en",
    length: 0,
    publishedTime: null,
    siteName: "Linear",
    textContent:
      "Q3 roadmap\n\nTrack the export work at https://linear.app/acme/issue/ENG-1423/chunked-export-for-frames-over-4096px and the follow-up dashboards.",
    title: "Q3 roadmap — Linear",
    url: "https://linear.app/acme/roadmap/q3",
  }
}

export function createMockClient(
  options: MockClientOptions = {},
): MockClientHandle {
  const latencyMs = options.latencyMs ?? 25
  const listeners = new Set<ApiNotificationListener>()
  const streamTimers = new Map<MessageRun["id"], StreamTimer>()
  const reportData = createMockReportData(options.reportSummary)

  let appSettings: AppSettings
  let workspaceList: Workspace[]
  let chatList: Chat[]
  let runsByChat: Record<string, MessageRun[]>
  let providerList: AnyModelProvider[]
  let modelsByProvider: Record<string, ModelProviderModel[]>
  let promptList: Prompt[]
  let skillList: Skill[]
  let toolList: ModelTool[]

  const applySeed = (extra?: Partial<MockSeed>) => {
    for (const timer of streamTimers.values()) clearInterval(timer)
    streamTimers.clear()

    const base = createDefaultSeed()
    const merged: MockSeed = { ...base, ...extra }

    appSettings = structuredClone(merged.appSettings)
    workspaceList = structuredClone(merged.workspaces)
    chatList = structuredClone(merged.chats)
    runsByChat = structuredClone(merged.messageRuns)
    providerList = structuredClone(merged.providers)
    modelsByProvider = structuredClone(merged.models)
    promptList = structuredClone(merged.prompts)
    skillList = structuredClone(merged.skills)
    toolList = structuredClone(merged.tools)

    appSettings = {
      ...appSettings,
      mcpServers: structuredClone(merged.mcpServers),
    }
  }

  applySeed(options.seed)

  const emit = (notification: ApiNotification) => {
    for (const listener of listeners) listener(notification)
  }

  const respond = <T>(compute: () => T): Promise<T> => {
    if (latencyMs <= 0) return Promise.resolve().then(compute)
    return new Promise<T>((resolve, reject) => {
      setTimeout(() => {
        try {
          resolve(compute())
        } catch (error) {
          reject(error instanceof Error ? error : new Error(String(error)))
        }
      }, latencyMs)
    })
  }

  const findRun = (id: MessageRun["id"]) => {
    for (const runs of Object.values(runsByChat)) {
      const index = runs.findIndex((run) => run.id === id)
      if (index !== -1) return { index, run: runs[index], runs }
    }
    return undefined
  }

  const setChatGenerating = (chatId: Chat["id"], isGenerating: boolean) => {
    chatList = chatList.map((chat) =>
      chat.id === chatId ? { ...chat, isGenerating } : chat,
    )
  }

  const startStreaming = (run: MessageRun, fullText: string) => {
    const existing = streamTimers.get(run.id)
    if (existing) clearInterval(existing)

    let cursor = 0
    const messageId = `am-live-${run.id}-${Date.now()}`

    const timer = setInterval(() => {
      const found = findRun(run.id)
      if (!found) {
        clearInterval(timer)
        streamTimers.delete(run.id)
        return
      }

      cursor = Math.min(fullText.length, cursor + 22)
      const done = cursor >= fullText.length
      const now = Date.now()

      const updatedRun: MessageRun = {
        ...found.run,
        status: done ? "completed" : "running",
        updatedAt: now,
        ...(done ? { completedAt: now } : {}),
        assistantMessages: [
          ...found.run.assistantMessages.filter(
            (message) => message.id !== messageId,
          ),
          {
            content: fullText.slice(0, cursor),
            createdAt: found.run.assistantMessages[0]?.createdAt ?? now,
            id: messageId,
            messageRunId: found.run.id,
            role: "assistant",
            tokenCount: Math.round(cursor / 4),
            tools: [],
          },
        ],
      }

      runsByChat = {
        ...runsByChat,
        [run.chatId]: found.runs.map((item, index) =>
          index === found.index ? updatedRun : item,
        ),
      }

      if (done) {
        clearInterval(timer)
        streamTimers.delete(run.id)
        setChatGenerating(run.chatId, false)
        emit({
          action: "messageRunUpdated",
          payload: { chatId: run.chatId, messageRunId: run.id },
        })
      } else {
        emit({
          action: "messageRunStreamed",
          payload: {
            chatId: run.chatId,
            message: { content: fullText.slice(0, cursor), id: messageId },
            messageRunId: run.id,
          },
        })
      }
    }, 35)

    streamTimers.set(run.id, timer)
  }

  const orderedSkills = () => [
    ...skillList.filter((skill) => !skill.builtin),
    ...skillList.filter((skill) => skill.builtin),
  ]

  const base: Required<ApiClient> = {
    appSettingsGet: () => respond(() => appSettings),
    appSettingsUpdate: (settings) =>
      respond(() => {
        appSettings = settings
        return appSettings
      }),

    workspaceGet: () => respond(() => workspaceList),
    workspaceCreate: (workspace) =>
      respond(() => {
        const created: Workspace = {
          ...workspace,
          id: `w${workspaceList.length + 1}-${Date.now().toString(36)}`,
          lastSelectedChatId: null,
        }
        workspaceList = [...workspaceList, created]
        return created
      }),
    workspaceUpdate: (workspace) =>
      respond(() => {
        workspaceList = workspaceList.map((item) =>
          item.id === workspace.id ? workspace : item,
        )
        return workspace
      }),
    workspaceDelete: (workspaceId) =>
      respond(() => {
        workspaceList = workspaceList.filter(
          (workspace) => workspace.id !== workspaceId,
        )
      }),

    chatGetByWorkspace: (workspaceId) =>
      respond(() =>
        chatList.filter((chat) => chat.workspaceId === workspaceId),
      ),
    chatDelete: (chatId) =>
      respond(() => {
        chatList = chatList.filter((chat) => chat.id !== chatId)
        const nextRuns = { ...runsByChat }
        delete nextRuns[chatId]
        runsByChat = nextRuns
      }),
    chatMessageSend: (
      chatId,
      message,
      model,
      workspaceId,
      initialSettings,
      modelSettings?: ModelRunSettings,
    ) =>
      respond(() => {
        const now = Date.now()
        const runId = `mr-${now.toString(36)}`
        let targetChat = chatList.find((chat) => chat.id === chatId)

        if (!targetChat) {
          targetChat = {
            createdAt: now,
            id: `c-${now.toString(36)}`,
            settings: initialSettings ?? { tools: [] },
            title: message.content.slice(0, 48) || "New chat",
            updatedAt: now,
            workspaceId,
          }
          chatList = [...chatList, targetChat]
          workspaceList = workspaceList.map((workspace) =>
            workspace.id === workspaceId
              ? { ...workspace, lastSelectedChatId: targetChat?.id ?? null }
              : workspace,
          )
        }

        const userMessage = {
          attachments: message.attachments ?? [],
          content: message.content,
          createdAt: now,
          id: `um-${now.toString(36)}`,
          messageRunId: runId,
          role: "user" as const,
          ...(message.attachmentReferences
            ? { attachmentReferences: message.attachmentReferences }
            : {}),
          ...(message.commandReference
            ? { commandReference: message.commandReference }
            : {}),
        }

        const run: MessageRun = {
          assistantMessages: [],
          chatId: targetChat.id,
          createdAt: now,
          error: null,
          id: runId,
          modelMeta: {
            name: model.name,
            provider: model.providerId,
            settings: modelSettings ?? {},
          },
          startedAt: now,
          status: "running",
          updatedAt: now,
          userMessage,
        }

        runsByChat = {
          ...runsByChat,
          [targetChat.id]: [...(runsByChat[targetChat.id] ?? []), run],
        }
        setChatGenerating(targetChat.id, true)
        emit({
          action: "messageRunUpdated",
          payload: { chatId: targetChat.id, messageRunId: runId },
        })

        const fullText = `${mockReplyChunks.join("")}`
        setTimeout(() => startStreaming(run, fullText), 120)

        return { chatId: targetChat.id, userMessage }
      }),
    chatHistoryCompact: () => respond(() => undefined),
    chatTokenEstimateGet: () => respond(() => 12_400),
    chatContextBreakdownGet: (query: ContextReportQuery) =>
      respond(() => resolveReportSummary(reportData, query)),
    chatContextSectionGet: <S extends ContextReportSectionKey>(
      _query: ContextReportQuery,
      section: S,
    ): Promise<ContextReportSectionMap[S]> =>
      respond(() => reportData.sections[section]),

    chatMessageRunGet: (chatId) => respond(() => runsByChat[chatId] ?? []),
    chatMessageRunRetry: (id, content) =>
      respond(() => {
        const found = findRun(id)
        if (!found) return
        const nextRun: MessageRun = {
          ...found.run,
          ...(content
            ? { userMessage: { ...found.run.userMessage, content } }
            : {}),
          assistantMessages: [],
          error: null,
          status: "running",
          updatedAt: Date.now(),
        }
        runsByChat = {
          ...runsByChat,
          [found.run.chatId]: found.runs.map((item, index) =>
            index === found.index ? nextRun : item,
          ),
        }
        setChatGenerating(found.run.chatId, true)
        emit({
          action: "messageRunUpdated",
          payload: { chatId: found.run.chatId, messageRunId: id },
        })
        setTimeout(() => startStreaming(nextRun, mockReplyChunks.join("")), 120)
      }),
    chatMessageRunResume: (id) =>
      respond(() => {
        const found = findRun(id)
        if (!found) return
        const nextRun: MessageRun = {
          ...found.run,
          continuationPrompt: null,
          error: null,
          status: "running",
        }
        runsByChat = {
          ...runsByChat,
          [found.run.chatId]: found.runs.map((item, index) =>
            index === found.index ? nextRun : item,
          ),
        }
        setChatGenerating(found.run.chatId, true)
        emit({
          action: "messageRunUpdated",
          payload: { chatId: found.run.chatId, messageRunId: id },
        })
        setTimeout(
          () =>
            startStreaming(
              nextRun,
              "Continuing from where I stopped — the remaining steps are now complete.",
            ),
          120,
        )
      }),
    chatMessageRunStop: (id) =>
      respond(() => {
        const found = findRun(id)
        if (!found) return
        const timer = streamTimers.get(id)
        if (timer) clearInterval(timer)
        streamTimers.delete(id)
        const nextRun: MessageRun = {
          ...found.run,
          completedAt: Date.now(),
          status: "stopped",
          updatedAt: Date.now(),
        }
        runsByChat = {
          ...runsByChat,
          [found.run.chatId]: found.runs.map((item, index) =>
            index === found.index ? nextRun : item,
          ),
        }
        setChatGenerating(found.run.chatId, false)
        emit({
          action: "messageRunUpdated",
          payload: { chatId: found.run.chatId, messageRunId: id },
        })
      }),
    chatMessageRunDelete: (id) =>
      respond(() => {
        for (const [chatId, runs] of Object.entries(runsByChat)) {
          if (runs.some((run) => run.id === id)) {
            runsByChat = {
              ...runsByChat,
              [chatId]: runs.filter((run) => run.id !== id),
            }
          }
        }
      }),
    chatMessageRunDeleteAfter: (id) =>
      respond(() => {
        for (const [chatId, runs] of Object.entries(runsByChat)) {
          const index = runs.findIndex((run) => run.id === id)
          if (index !== -1) {
            runsByChat = { ...runsByChat, [chatId]: runs.slice(0, index + 1) }
          }
        }
      }),
    chatMessageRunAnswer: (id, answer: string, answers?: FollowupAnswer[]) =>
      respond(() => {
        const found = findRun(id)
        if (!found) return

        const approval = found.run.toolApproval
        const decision = approval
          ? parseToolApprovalAnswer(answer).decision
          : null
        const isDenied = decision === "deny"

        const updatedMessages = found.run.assistantMessages.map((message) => {
          if (message.role !== "assistant" || !approval) return message
          return {
            ...message,
            tools: message.tools.map((tool) =>
              tool.id === approval.toolCallId
                ? {
                    ...tool,
                    status: isDenied
                      ? ("denied" as const)
                      : ("completed" as const),
                    result: isDenied
                      ? { error: "Denied by user", ok: false }
                      : { number: 142, ok: true },
                  }
                : tool,
            ),
          }
        })

        const nextRun: MessageRun = {
          ...found.run,
          assistantMessages: [
            ...updatedMessages,
            ...(answers
              ? [
                  {
                    answers,
                    content: formatFollowupAnswers(answers),
                    createdAt: Date.now(),
                    id: `ua-${Date.now()}`,
                    messageRunId: id,
                    role: "user_answer" as const,
                  },
                ]
              : []),
          ],
          continuationPrompt: null,
          followupQuestion: null,
          status: "running",
          toolApproval: null,
          updatedAt: Date.now(),
        }

        runsByChat = {
          ...runsByChat,
          [found.run.chatId]: found.runs.map((item, index) =>
            index === found.index ? nextRun : item,
          ),
        }
        setChatGenerating(found.run.chatId, true)
        emit({
          action: "messageRunUpdated",
          payload: { chatId: found.run.chatId, messageRunId: id },
        })

        const reply = isDenied
          ? "Understood — I won't post the comment. Anything you'd like to adjust?"
          : "Done — posted the comment on acme/figma-mcp#142 and linked the fix in #145."
        setTimeout(() => startStreaming(nextRun, reply), 120)
      }),
    chatSettingsUpdate: (chatId, settings) =>
      respond(() => {
        chatList = chatList.map((chat) =>
          chat.id === chatId ? { ...chat, settings } : chat,
        )
        const chat = chatList.find((item) => item.id === chatId)
        if (!chat) throw new Error("Chat not found")
        return chat
      }),
    chatTitleUpdate: (chatId, title) =>
      respond(() => {
        chatList = chatList.map((chat) =>
          chat.id === chatId ? { ...chat, title } : chat,
        )
        const chat = chatList.find((item) => item.id === chatId)
        if (!chat) throw new Error("Chat not found")
        return chat
      }),
    chatTodoListClear: (chatId) =>
      respond(() => {
        chatList = chatList.map((chat) =>
          chat.id === chatId ? { ...chat, todoList: null } : chat,
        )
      }),
    generatedFileGet: (fileId) =>
      respond((): GeneratedFile => {
        for (const runs of Object.values(runsByChat)) {
          for (const run of runs) {
            for (const message of run.assistantMessages) {
              if (message.role !== "assistant") continue
              for (const tool of message.tools) {
                if (tool.result?.fileId === fileId) {
                  return {
                    chatId: run.chatId,
                    content:
                      "# Interview themes\n\n1. Teams struggle with export reliability.\n2. Pricing tiers are hard to understand.\n3. Onboarding needs a quick template gallery.\n",
                    createdAt: run.createdAt,
                    filename:
                      typeof tool.result.filename === "string"
                        ? tool.result.filename
                        : "interview-themes.md",
                    id: fileId,
                    mimeType: "text/markdown",
                    size: 4300,
                    updatedAt: run.updatedAt,
                  }
                }
              }
            }
          }
        }
        throw new Error("File not found")
      }),

    modelProviderTypeGet: () =>
      respond(() => [
        { name: "OpenAI", type: "openai" as const },
        { name: "OpenRouter", type: "openrouter" as const },
        { name: "Ollama", type: "ollama" as const },
      ]),
    modelProviderGet: () => respond(() => providerList),
    modelProviderCreate: (modelProvider) =>
      respond(() => {
        const id = `p-${Date.now().toString(36)}`
        const created = buildProvider(modelProvider, id)
        providerList = [...providerList, created]
        const names = Object.keys(modelProvider.models ?? {})
        modelsByProvider = {
          ...modelsByProvider,
          [id]: names.map((name) => ({
            id: `${id}::${name}`,
            name,
            providerId: id,
          })),
        }
        return created
      }),
    modelProviderUpdate: (modelProvider) =>
      respond(() => {
        providerList = providerList.map((item) =>
          item.id === modelProvider.id ? modelProvider : item,
        )
        return modelProvider
      }),
    modelProviderDelete: (id) =>
      respond(() => {
        providerList = providerList.filter((item) => item.id !== id)
      }),
    modelProviderModelGet: (providerId) =>
      respond(() => modelsByProvider[providerId] ?? []),
    modelProviderCheck: (provider): Promise<ModelProviderCheckResult> =>
      respond(() =>
        provider.type === "ollama"
          ? { message: "fetch failed", success: false }
          : {
              latencyMs: 312,
              message: "Connected",
              models: modelsByProvider[provider.id]?.map(
                (model) => model.name,
              ) ?? ["gpt-5", "gpt-4.1"],
              success: true,
            },
      ),
    modelToolGet: () => respond(() => toolList),

    mcpServerGet: () => respond(() => appSettings.mcpServers ?? []),
    mcpServerUpdate: (servers: McpServer[]) =>
      respond(() => {
        appSettings = { ...appSettings, mcpServers: servers }
        return servers
      }),
    mcpServerToolsGet: (server: McpServer) =>
      respond(() => mcpToolsFor(server)),

    promptGet: () => respond(() => promptList),
    promptCreate: (prompt) =>
      respond(() => {
        const created = {
          ...prompt,
          builtin: false,
          id: `p-${Date.now().toString(36)}`,
        }
        promptList = [...promptList, created]
        return created
      }),
    promptUpdate: (prompt) =>
      respond(() => {
        promptList = promptList.map((item) =>
          item.id === prompt.id ? prompt : item,
        )
        return prompt
      }),
    promptDelete: (id) =>
      respond(() => {
        promptList = promptList.filter((item) => item.id !== id)
      }),

    skillGet: () => respond(orderedSkills),
    skillCreate: (skill) =>
      respond(() => {
        const created = {
          ...skill,
          builtin: false,
          id: `s-${Date.now().toString(36)}`,
        }
        skillList = [...skillList, created]
        return created
      }),
    skillUpdate: (skill) =>
      respond(() => {
        skillList = skillList.map((item) =>
          item.id === skill.id ? skill : item,
        )
        return skill
      }),
    skillDelete: (id) =>
      respond(() => {
        skillList = skillList.filter((item) => item.id !== id)
      }),

    dataDeleteAll: (options) =>
      respond(() => {
        const fresh: Workspace = {
          id: "w-fresh",
          lastSelectedChatId: null,
          name: "Default",
        }
        workspaceList = [fresh]
        chatList = []
        runsByChat = {}
        if (options?.includeConfig) {
          providerList = []
          appSettings = { ...appSettings, mcpServers: [] }
        }
        emit({ action: "chatsChanged" })
        return fresh
      }),

    pageContentGet: () =>
      respond(() => [
        {
          id: 1,
          title: "Q3 roadmap — Linear",
          url: "https://linear.app/acme/roadmap/q3",
        },
        {
          id: 2,
          title: "Interview notes — Google Docs",
          url: "https://docs.google.com/document/d/1",
        },
      ]),
    pageContentGetById: (id) => respond(() => createPageContent(id)),
    pageContentSelectionGet: () => respond(() => null),

    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }

  const record: Record<string, unknown> = { ...base, ...options.overrides }
  for (const method of options.pending ?? []) {
    record[method] = () => new Promise<never>(() => {})
  }

  const client = record as unknown as ApiClient

  if (typeof window !== "undefined") {
    window.addEventListener("beforeunload", () => {
      for (const timer of streamTimers.values()) clearInterval(timer)
      streamTimers.clear()
    })
  }

  return {
    client,
    controls: {
      emit,
      reset: () => applySeed(options.seed),
    },
  }
}
