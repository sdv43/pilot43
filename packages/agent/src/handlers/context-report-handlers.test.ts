import type {
  Chat,
  ContextReportQuery,
  MessageRun,
  Skill,
  Workspace,
} from "@pilot43/protocol"

import {
  getToolResultImages,
  serializeUserMessageContent,
} from "@pilot43/protocol"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Tool } from "../tools/types"

import { createTestContext } from "../test-utils"
import { estimateChatTokens, handleChatTokenEstimateGet } from "./chat-handlers"
import {
  handleChatContextBreakdownGet,
  handleChatContextSectionGet,
} from "./context-report-handlers"
import { resetContextReportToolCache } from "./context-report-tool-cache"
import { buildSkillsCatalogText } from "./message-run-handlers/utils/prepare-run"

function makeTool(
  name: string,
  options: { group?: string; hidden?: boolean } = {},
): Tool {
  return {
    definition: {
      description: `Description of ${name}`,
      id: name,
      name,
      ...(options.hidden ? { hidden: true } : {}),
    },
    execute: vi.fn(),
    inputSchema: {
      additionalProperties: false,
      properties: {
        url: { description: "Target URL", type: "string" },
      },
      required: ["url"],
      type: "object",
    },
    ...(options.group ? { group: options.group } : {}),
  }
}

function makeChat(overrides: Partial<Chat> = {}): Chat {
  return {
    id: "chat-1",
    settings: { tools: [{ enabled: true, name: "read_webpage" }] },
    title: "Pricing review",
    workspaceId: "ws-1",
    ...overrides,
  }
}

function makeRun(
  index: number,
  overrides: Partial<MessageRun> = {},
): MessageRun {
  return {
    assistantMessages: [],
    chatId: "chat-1",
    createdAt: index * 100,
    error: null,
    id: `run-${index}`,
    modelMeta: { name: "claude-test", provider: "provider-1", settings: {} },
    status: "completed",
    updatedAt: index * 100,
    userMessage: {
      attachments: [],
      content: `User request number ${index}`,
      createdAt: index * 100,
      id: `user-${index}`,
      messageRunId: `run-${index}`,
      role: "user",
    },
    ...overrides,
  }
}

function makeToolAssistant(
  index: number,
  resultText: string,
  overrides: Partial<
    Extract<MessageRun["assistantMessages"][number], { role: "assistant" }>
  > = {},
) {
  return {
    content: `Answer ${index}`,
    createdAt: index * 100 + 10,
    id: `assistant-${index}`,
    messageRunId: `run-${index}`,
    role: "assistant" as const,
    tools: [
      {
        args: { url: "https://example.com" },
        id: `call-${index}`,
        name: "read_webpage",
        result: { content: resultText, ok: true },
        status: "completed" as const,
      },
    ],
    ...overrides,
  }
}

const workspace: Workspace = {
  id: "ws-1",
  lastSelectedChatId: "chat-1",
  name: "Personal",
  systemPrompt: "Always answer briefly.",
}

function setupContext(options: {
  chat?: Chat
  runs?: MessageRun[]
  toolInstructions?: { source: string; text: string }[]
}) {
  const ctx = createTestContext({
    systemPrompt: () => "You are Pilot43, a browser assistant.",
  })

  ctx.store.getChatById.mockResolvedValue(options.chat)
  ctx.store.getMessageRunsByChat.mockResolvedValue(options.runs ?? [])
  ctx.store.getWorkspaceById.mockResolvedValue(workspace)
  ctx.store.getAppSettings.mockResolvedValue({ id: "app" })
  ctx.store.getModelProviderById.mockResolvedValue(undefined)
  ctx.store.getAllPrompts.mockResolvedValue([])
  ctx.store.getAllSkills.mockResolvedValue([userSkillFixture])

  ctx.toolset = {
    providers: [
      {
        resolveInstructions: () =>
          Promise.resolve(options.toolInstructions ?? []),
        resolveTools: () =>
          Promise.resolve([
            makeTool("mcp__github__search_issues", { group: "github" }),
          ]),
      },
    ],
    tools: [
      makeTool("read_webpage"),
      makeTool("fetch"),
      makeTool("hidden_tool", { hidden: true }),
    ],
  }

  return ctx
}

const userSkillFixture: Skill = {
  builtin: false,
  description: "Turn PRs into release notes",
  id: "skill-release-notes",
  instructions: "# Release notes\n\n1. Collect PRs.",
  name: "release-notes",
}

function baseQuery(
  overrides: Partial<ContextReportQuery> = {},
): ContextReportQuery {
  return {
    chatId: "chat-1",
    model: {
      contextWindow: 200_000,
      name: "claude-test",
      providerId: "provider-1",
    },
    workspaceId: "ws-1",
    ...overrides,
  }
}

beforeEach(() => {
  resetContextReportToolCache()
})

describe("context report handlers", () => {
  it("reconciles the 7 categories to the footer estimate and integer percents to 100", async () => {
    const runs = [
      makeRun(1, {
        assistantMessages: [
          {
            content: "Measured reply",
            createdAt: 110,
            id: "a-1",
            messageRunId: "run-1",
            promptTokens: 50_000,
            role: "assistant",
            tokenCount: 200,
            tools: [],
          },
          {
            content: "Follow-up",
            createdAt: 120,
            id: "a-2",
            messageRunId: "run-1",
            role: "assistant",
            tokenCount: 300,
            tools: [],
          },
        ],
      }),
    ]
    const chat = makeChat()
    const ctx = setupContext({
      chat,
      runs,
      toolInstructions: [
        { source: "mcp__github", text: "Use github tools carefully." },
      ],
    })
    const query = baseQuery({
      draft: { attachments: [], content: "Draft question" },
    })
    const summary = await handleChatContextBreakdownGet(ctx, query)

    expect(summary.categories).toHaveLength(7)
    expect(summary.measured).toBe(true)
    const expectedDraft = Math.ceil(
      "<userRequest>\nDraft question\n</userRequest>".length / 4,
    )
    expect(summary.totalTokens).toBe(50_000 + 200 + 300 + expectedDraft)
    expect(
      summary.categories.reduce(
        (total, category) => total + category.tokens,
        0,
      ),
    ).toBe(summary.totalTokens)
    expect(
      summary.categories.reduce(
        (total, category) => total + category.percent,
        0,
      ),
    ).toBe(100)
    expect(summary.contextWindow).toBe(200_000)
    expect(summary.percentOfWindow).toBe(
      Math.round((summary.totalTokens / 200_000) * 100),
    )
    expect(summary.freeTokens).toBe(200_000 - summary.totalTokens)
    expect(summary.chatTitle).toBe("Pricing review")
    expect(
      summary.systemSources.reduce((total, source) => total + source.tokens, 0),
    ).toBe(summary.systemTokens)
    expect(
      summary.systemSources.reduce(
        (total, source) => total + source.percentOfSystem,
        0,
      ),
    ).toBeCloseTo(100, 5)
    expect(summary.systemSources.map((source) => source.kind)).toEqual([
      "base",
      "tool",
      "skills",
      "workspace",
    ])
  })

  it("returns exact system prompt raw text and inner texts per source", async () => {
    const ctx = setupContext({
      chat: makeChat(),
      toolInstructions: [
        { source: "mcp__github", text: "Use github tools carefully." },
      ],
    })

    const section = await handleChatContextSectionGet(
      ctx,
      baseQuery(),
      "system",
    )

    expect(section.text).toBe(
      [
        "You are Pilot43, a browser assistant.",
        '<tool_instructions source="mcp__github">\nUse github tools carefully.\n</tool_instructions>',
        `<available_skills>\n${buildSkillsCatalogText([userSkillFixture])}\n</available_skills>`,
        "<workspace_instructions>\nAlways answer briefly.\n</workspace_instructions>",
      ].join("\n\n"),
    )
    expect(section.chars).toBe(section.text.length)
    expect(section.sources.map((source) => source.rawText).join("")).toBe(
      section.text,
    )
    expect(section.sources[1]?.innerText).toBe("Use github tools carefully.")
    expect(section.sources[2]?.innerText).toBe(
      buildSkillsCatalogText([userSkillFixture]),
    )
    expect(section.sources[3]?.innerText).toBe("Always answer briefly.")
    expect(
      section.sources.reduce((total, source) => total + source.tokens, 0),
    ).toBe(section.tokens)

    const summary = await handleChatContextBreakdownGet(ctx, baseQuery())
    expect(section.tokens).toBe(summary.systemTokens)
  })

  it("omits the skills source when every skill is disabled in the workspace", async () => {
    const ctx = setupContext({ chat: makeChat() })
    ctx.store.getWorkspaceById.mockResolvedValue({
      ...workspace,
      skills: { disabled: [], enableNewSkills: false, enabled: [] },
    })

    const section = await handleChatContextSectionGet(
      ctx,
      baseQuery(),
      "system",
    )

    expect(section.sources.map((source) => source.kind)).toEqual([
      "base",
      "workspace",
    ])
    expect(section.text).not.toContain("available_skills")
  })

  it("builds tool groups and input schemas with matching token sums", async () => {
    const ctx = setupContext({ chat: makeChat() })
    ctx.store.getWorkspaceById.mockResolvedValue({
      ...workspace,
      toolPermissions: {
        builtin: { level: "allow", tools: { fetch: "disabled" } },
      },
    })

    const summary = await handleChatContextBreakdownGet(ctx, baseQuery())
    const section = await handleChatContextSectionGet(ctx, baseQuery(), "tools")
    const toolsCategory = summary.categories.find(
      (category) => category.id === "tools",
    )

    expect(section.tokens).toBe(toolsCategory?.tokens)
    expect(
      section.groups.reduce((total, group) => total + group.tokens, 0),
    ).toBe(section.tokens)
    const allNames = section.groups.flatMap((group) =>
      group.tools.map((tool) => tool.name),
    )
    expect(allNames).not.toContain("fetch")
    for (const group of section.groups) {
      expect(group.tools.reduce((total, tool) => total + tool.tokens, 0)).toBe(
        group.tokens,
      )
      for (const tool of group.tools) {
        expect(JSON.parse(tool.schemaJson)).toHaveProperty("type", "object")
      }
    }
    const groupIds = section.groups.map((group) => group.id)
    expect(groupIds).toEqual(["builtin", "mcp:github"])
  })

  it("shows shortened tool results as sent vs original", async () => {
    const bigOld = "x".repeat(40_000)
    const bigMiddle = "y".repeat(40_000)
    const runs = [
      makeRun(1, { assistantMessages: [makeToolAssistant(1, bigOld)] }),
      makeRun(2, { assistantMessages: [makeToolAssistant(2, bigMiddle)] }),
      makeRun(3, {
        assistantMessages: [
          {
            content: "Recent answer",
            createdAt: 310,
            id: "a-3",
            messageRunId: "run-3",
            role: "assistant",
            tools: [],
          },
        ],
      }),
    ]
    const ctx = setupContext({ chat: makeChat(), runs })
    const section = await handleChatContextSectionGet(
      ctx,
      baseQuery(),
      "tool-results",
    )

    expect(section.totalCount).toBe(2)
    expect(section.budgetChars).toBe(60_000)
    expect(section.shortenedCount).toBeGreaterThanOrEqual(1)
    expect(section.argsTokens + section.resultsTokens).toBe(section.tokens)
    expect(
      section.items.reduce((total, item) => total + item.totalTokens, 0),
    ).toBe(section.tokens)

    for (const item of section.items) {
      expect(item.argsTokens + item.asSentTokens).toBe(item.totalTokens)
    }

    const elided = section.items.find((item) => item.elision !== "none")
    expect(elided).toBeDefined()
    expect(elided!.originalResult.length).toBeGreaterThan(
      elided!.asSentResult.length,
    )
  })

  it("splits messages into summary, user and assistant buckets without double counting", async () => {
    const runs = [
      makeRun(1, {
        assistantMessages: [
          {
            content: "Old reply",
            createdAt: 110,
            id: "a-old",
            messageRunId: "run-1",
            role: "assistant",
            thoughts: "Old private thoughts",
            tools: [],
          },
        ],
      }),
      makeRun(2, {
        assistantMessages: [
          {
            content: "Middle reply",
            createdAt: 210,
            id: "a-middle",
            messageRunId: "run-2",
            role: "assistant",
            thoughts: "Middle thoughts",
            tools: [],
          },
        ],
      }),
      makeRun(3, {
        assistantMessages: [
          {
            content: "Current reply",
            createdAt: 310,
            id: "a-current",
            messageRunId: "run-3",
            role: "assistant",
            thoughts: "Current thoughts",
            tools: [],
          },
        ],
      }),
    ]
    const chat = makeChat({
      historySummary: {
        content: "Earlier discussion summary",
        createdAt: 150,
        throughRunId: "run-1",
        tokenCount: 100,
      },
      todoList: "- [ ] Compare plans",
    })
    const ctx = setupContext({ chat, runs })
    const section = await handleChatContextSectionGet(
      ctx,
      baseQuery(),
      "messages",
    )

    expect(
      section.summaryTokens + section.userTokens + section.assistantTokens,
    ).toBe(section.tokens)
    for (const bucket of ["summary", "user", "assistant"] as const) {
      const bucketItems = section.items.filter((item) => item.bucket === bucket)
      const bucketTotal =
        bucket === "summary"
          ? section.summaryTokens
          : bucket === "user"
            ? section.userTokens
            : section.assistantTokens
      expect(bucketItems.reduce((total, item) => total + item.tokens, 0)).toBe(
        bucketTotal,
      )
    }

    const summaryItem = section.items.find((item) => item.bucket === "summary")
    expect(summaryItem?.contentText).toContain("Earlier discussion summary")

    const current = section.items.find((item) =>
      item.contentText.includes("Current reply"),
    )
    // Idle chat simulates the next request: run-3 is a finished run, so its
    // reasoning is not sent.
    expect(current?.reasoningText).toBeNull()
    expect(current?.footerNote).toContain(
      "Reasoning of finished runs is not sent",
    )

    // run-1 is covered by the summary, so its reply is not sent at all.
    expect(
      section.items.some((item) => item.contentText.includes("Old reply")),
    ).toBe(false)

    const middle = section.items.find((item) =>
      item.contentText.includes("Middle reply"),
    )
    expect(middle?.reasoningText).toBeNull()
    expect(middle?.footerNote).toContain(
      "Reasoning of finished runs is not sent",
    )

    const todoItem = section.items.find((item) => item.kind === "context")
    expect(todoItem?.contentText).toContain("<todo_list>")
  })

  it("separates draft, sent attachments and images without double counting", async () => {
    const pngBase64 = "aGVsbG8="
    const runs = [
      makeRun(1, {
        assistantMessages: [makeToolAssistant(1, "result with image")],
        userMessage: {
          attachments: [
            {
              content: "Text attachment body",
              mediaType: "text/plain",
              name: "doc.txt",
              size: 19,
              type: "file",
            },
            {
              content: pngBase64,
              mediaType: "image/png",
              name: "upload.png",
              size: 5,
              type: "file",
            },
          ],
          content: "Look at these",
          createdAt: 100,
          id: "user-1",
          messageRunId: "run-1",
          role: "user",
        },
      }),
    ]
    // Add a tool-result image by embedding an image block in result.
    runs[0].assistantMessages[0] = makeToolAssistant(1, "ignored", {
      tools: [
        {
          args: {},
          id: "call-img",
          name: "read_webpage",
          result: {
            images: [{ data: pngBase64, mimeType: "image/png" }],
            ok: true,
          },
          status: "completed",
        },
      ],
    })
    expect(
      getToolResultImages(
        runs[0].assistantMessages[0].role === "assistant"
          ? runs[0].assistantMessages[0].tools[0].result
          : null,
      ).length,
    ).toBe(1)

    const ctx = setupContext({ chat: makeChat(), runs })
    const query = baseQuery({
      draft: {
        attachments: [
          {
            byline: null,
            content: null,
            dir: null,
            excerpt: null,
            id: 1,
            lang: null,
            length: 9,
            publishedTime: null,
            siteName: null,
            textContent: "Page text",
            title: "Tab title",
            type: "page-content",
            url: "https://linear.app/acme",
          },
          {
            content: pngBase64,
            mediaType: "image/png",
            name: "draft.png",
            size: 5,
            type: "file",
          },
        ],
        content: "Draft with attachments",
      },
    })

    const summary = await handleChatContextBreakdownGet(ctx, query)
    const draftSection = await handleChatContextSectionGet(ctx, query, "draft")
    const sentSection = await handleChatContextSectionGet(
      ctx,
      query,
      "attachments",
    )
    const imagesSection = await handleChatContextSectionGet(
      ctx,
      query,
      "images",
    )

    expect(draftSection.scope).toBe("draft")
    expect(draftSection.items.map((item) => item.typeLabel)).toContain(
      "Message",
    )
    expect(draftSection.items.map((item) => item.typeLabel)).toContain("Tab")
    expect(draftSection.items.map((item) => item.typeLabel)).toContain("Image")
    expect(
      draftSection.items.find((item) => item.typeLabel === "Image")?.tokens,
    ).toBe(0)
    expect(draftSection.items.reduce((t, i) => t + i.tokens, 0)).toBe(
      draftSection.tokens,
    )
    expect(draftSection.tokens).toBe(
      summary.categories.find((c) => c.id === "draft")?.tokens,
    )

    expect(sentSection.scope).toBe("sent")
    expect(sentSection.items).toHaveLength(2)
    expect(sentSection.items[0]?.title).toBe("doc.txt")
    expect(sentSection.items[0]?.xmlText).toContain('name="doc.txt"')
    expect(sentSection.items[1]?.typeLabel).toBe("Image")
    expect(sentSection.items[1]?.tokens).toBe(0)
    expect(sentSection.items.reduce((t, i) => t + i.tokens, 0)).toBe(
      sentSection.tokens,
    )

    // 1 user upload + 1 tool image + 1 draft image = 3 images.
    expect(imagesSection.count).toBe(3)
    expect(summary.categories.find((c) => c.id === "images")?.label).toBe(
      "Images (3)",
    )
    expect(imagesSection.items.reduce((t, i) => t + i.tokens, 0)).toBe(
      imagesSection.tokens,
    )
    for (const image of imagesSection.items) {
      expect(image.dataUrl.startsWith("data:image/png;base64,")).toBe(true)
      expect(image.tokens).toBeGreaterThan(0)
    }
    expect(imagesSection.items.map((i) => i.sourceLabel)).toEqual(
      expect.arrayContaining([
        "User upload",
        "Tool · read_webpage",
        "Draft upload",
      ]),
    )
  })

  it("handles unknown context window and unmeasured new chats", async () => {
    const ctx = setupContext({ chat: undefined })
    ctx.store.getWorkspaceById.mockResolvedValue(workspace)

    const summary = await handleChatContextBreakdownGet(
      ctx,
      baseQuery({
        chatId: null,
        model: {
          name: "custom-local-model",
          providerId: "provider-1",
        },
      }),
    )

    expect(summary.measured).toBe(false)
    expect(summary.contextWindow).toBeNull()
    expect(summary.windowUsedShare).toBeNull()
    expect(summary.percentOfWindow).toBeNull()
    expect(summary.freeTokens).toBeNull()
    expect(summary.isHigh).toBe(false)
    expect(summary.totalTokens).toBeGreaterThan(0)
    expect(summary.categories.reduce((total, c) => total + c.tokens, 0)).toBe(
      summary.totalTokens,
    )
    expect(summary.categories.reduce((total, c) => total + c.percent, 0)).toBe(
      100,
    )
    expect(estimateChatTokens([], undefined)).toBeNull()
  })

  it("throws Chat not found only when a non-null chatId is missing", async () => {
    const ctx = setupContext({ chat: undefined })
    await expect(
      handleChatContextBreakdownGet(ctx, baseQuery({ chatId: "missing" })),
    ).rejects.toThrow("Chat not found")
    await expect(
      handleChatContextSectionGet(
        ctx,
        baseQuery({ chatId: "missing" }),
        "system",
      ),
    ).rejects.toThrow("Chat not found")
    await expect(
      handleChatContextBreakdownGet(ctx, baseQuery({ chatId: null })),
    ).resolves.toMatchObject({ chatTitle: "New chat", hasMessages: false })
  })

  it("reports over-window percents above 100, summarising flag and empty-chat flags", async () => {
    const runs = [
      makeRun(1, {
        assistantMessages: [
          {
            content: "Huge reply",
            createdAt: 110,
            id: "a-big",
            messageRunId: "run-1",
            promptTokens: 250_000,
            role: "assistant",
            tokenCount: 100,
            tools: [],
          },
        ],
      }),
    ]
    const summarisingCtx = setupContext({
      chat: makeChat({ isSummarisingHistory: true }),
      runs,
    })
    const overSummary = await handleChatContextBreakdownGet(
      summarisingCtx,
      baseQuery(),
    )
    expect(overSummary.percentOfWindow).toBeGreaterThan(100)
    expect(overSummary.windowUsedShare).toBeGreaterThan(1)
    expect(overSummary.isHigh).toBe(true)
    expect(overSummary.isSummarising).toBe(true)
    expect(overSummary.hasMessages).toBe(true)
    expect(overSummary.toolCount).toBeGreaterThan(0)

    const emptyCtx = setupContext({ chat: makeChat(), runs: [] })
    const emptySummary = await handleChatContextBreakdownGet(
      emptyCtx,
      baseQuery(),
    )
    expect(emptySummary.hasMessages).toBe(false)
    expect(emptySummary.isSummarising).toBe(false)
  })

  it("keeps conversation items in request order, oldest first", async () => {
    const runs = [
      makeRun(1, {
        assistantMessages: [
          {
            content: "Reply one",
            createdAt: 110,
            id: "a-1",
            messageRunId: "run-1",
            role: "assistant",
            tools: [],
          },
        ],
      }),
      makeRun(2, {
        assistantMessages: [
          {
            content: "Reply two",
            createdAt: 210,
            id: "a-2",
            messageRunId: "run-2",
            role: "assistant",
            tools: [],
          },
        ],
      }),
    ]
    const ctx = setupContext({ chat: makeChat(), runs })
    const section = await handleChatContextSectionGet(
      ctx,
      baseQuery(),
      "messages",
    )
    const sequence = section.items.map(
      (item) => `${item.runLabel}:${item.bucket}`,
    )
    expect(sequence).toEqual([
      "Run 1:user",
      "Run 1:assistant",
      "Run 2:user",
      "Run 2:assistant",
    ])
  })

  it("sorts tools inside groups largest first and marks Built-in group title", async () => {
    const ctx = setupContext({ chat: makeChat() })
    const section = await handleChatContextSectionGet(ctx, baseQuery(), "tools")
    expect(section.groups[0]?.title).toBe("Built-in")
    for (const group of section.groups) {
      for (let i = 1; i < group.tools.length; i += 1) {
        expect(group.tools[i - 1].tokens).toBeGreaterThanOrEqual(
          group.tools[i].tokens,
        )
      }
    }
  })

  it("simulates the next request when idle: elides last finished run tool results and drops its reasoning", async () => {
    const bigResult = "x".repeat(80_000)
    const runs = [
      makeRun(1, {
        assistantMessages: [
          {
            content: "First reply",
            createdAt: 110,
            id: "a-1",
            messageRunId: "run-1",
            role: "assistant",
            thoughts: "First thoughts",
            tools: [],
          },
        ],
      }),
      makeRun(2, {
        assistantMessages: [
          makeToolAssistant(2, bigResult, { thoughts: "Last thoughts" }),
        ],
      }),
    ]
    const ctx = setupContext({ chat: makeChat(), runs })
    const toolResults = await handleChatContextSectionGet(
      ctx,
      baseQuery(),
      "tool-results",
    )
    const messages = await handleChatContextSectionGet(
      ctx,
      baseQuery(),
      "messages",
    )

    const bigItem = toolResults.items.find(
      (item) => item.originalResult.length >= bigResult.length - 200,
    )
    expect(bigItem).toBeDefined()
    expect(bigItem?.runId).toBe("run-2")
    expect(bigItem?.elision).toBe("elided")
    expect(bigItem?.asSentResult.length).toBeLessThan(1000)

    const lastAssistant = messages.items.find((item) =>
      item.contentText.includes("Answer 2"),
    )
    expect(lastAssistant?.runLabel).toBe("Run 2")
    expect(lastAssistant?.reasoningText).toBeNull()
    expect(lastAssistant?.footerNote).toContain(
      "Reasoning of finished runs is not sent",
    )
    const userItems = messages.items.filter((item) => item.bucket === "user")
    expect(userItems.map((item) => item.runLabel)).toEqual(["Run 1", "Run 2"])
  })

  it("sends reasoning of the active run unless the provider is OpenAI", async () => {
    const runs = [
      makeRun(1, {
        assistantMessages: [
          {
            content: "Active reply",
            createdAt: 110,
            id: "a-1",
            messageRunId: "run-1",
            role: "assistant",
            thoughts: "Active thoughts",
            tools: [],
          },
        ],
      }),
    ]
    const chat = makeChat({ isGenerating: true })
    const ctx = setupContext({ chat, runs })

    const nonOpenAi = await handleChatContextSectionGet(
      ctx,
      baseQuery(),
      "messages",
    )
    const nonOpenAiItem = nonOpenAi.items.find(
      (item) => item.kind === "assistant",
    )
    expect(nonOpenAiItem?.reasoningText).toBe("Active thoughts")
    expect(nonOpenAiItem?.title).toContain("current run")

    ctx.store.getModelProviderById.mockResolvedValue({
      id: "provider-1",
      name: "OpenAI",
      settings: { apiKey: "test-key" },
      type: "openai",
    })
    const openAi = await handleChatContextSectionGet(
      ctx,
      baseQuery(),
      "messages",
    )
    const openAiItem = openAi.items.find((item) => item.kind === "assistant")
    expect(openAiItem?.reasoningText).toBeNull()
    expect(openAiItem?.subtitle).toBe("Assistant text")
    expect(openAiItem?.footerNote).toContain(
      "Reasoning of finished runs is not sent",
    )
  })

  it("keeps system and tools categories after /compact and reconciles with chatTokenEstimateGet", async () => {
    const runs = [
      makeRun(1, {
        assistantMessages: [
          {
            content: "First answer",
            createdAt: 110,
            id: "a-1",
            messageRunId: "run-1",
            promptTokens: 40_000,
            role: "assistant",
            tokenCount: 50,
            tools: [],
          },
        ],
      }),
      makeRun(2, {
        assistantMessages: [
          {
            content: "Second answer",
            createdAt: 210,
            id: "a-2",
            messageRunId: "run-2",
            promptTokens: 41_000,
            role: "assistant",
            tokenCount: 60,
            tools: [],
          },
        ],
      }),
    ]
    const chat = makeChat({
      historySummary: {
        content: "Compacted conversation summary",
        createdAt: 500,
        throughRunId: "run-2",
        tokenCount: 4,
      },
    })
    const ctx = setupContext({ chat, runs })

    const summary = await handleChatTokenEstimateGet(ctx, "chat-1")
    const report = await handleChatContextBreakdownGet(ctx, baseQuery())
    const messages = await handleChatContextSectionGet(
      ctx,
      baseQuery(),
      "messages",
    )

    expect(summary).not.toBeNull()
    expect(summary!).toBeGreaterThan(100)
    const categoryTokens = (id: string) =>
      report.categories.find((category) => category.id === id)?.tokens ?? 0
    expect(categoryTokens("system")).toBeGreaterThan(0)
    expect(categoryTokens("tools")).toBeGreaterThan(0)
    expect(report.measured).toBe(true)
    expect(report.totalTokens).toBe(summary)
    expect(report.totalTokens).toBeGreaterThan(100)
    expect(
      report.categories.reduce((total, category) => total + category.tokens, 0),
    ).toBe(report.totalTokens)

    const summaryItem = messages.items.find((item) => item.kind === "summary")
    expect(summaryItem?.contentText).toContain("Compacted conversation summary")
    expect(summaryItem?.runLabel).toBe("Runs 1–2")

    const draft = { attachments: [], content: "Follow-up after compact" }
    const withDraft = await handleChatContextBreakdownGet(
      ctx,
      baseQuery({ draft }),
    )
    const draftFooter = Math.ceil(
      serializeUserMessageContent({
        attachments: [],
        content: draft.content,
      }).length / 4,
    )
    expect(withDraft.totalTokens).toBe(summary! + draftFooter)
    expect(
      withDraft.categories.reduce(
        (total, category) => total + category.tokens,
        0,
      ),
    ).toBe(withDraft.totalTokens)
  })

  it("adds draft image tokens to measured total without reducing system, tools or messages", async () => {
    const runs = [
      makeRun(1, {
        assistantMessages: [
          {
            content: "Measured reply",
            createdAt: 110,
            id: "a-1",
            messageRunId: "run-1",
            promptTokens: 50_000,
            role: "assistant",
            tokenCount: 200,
            tools: [],
          },
        ],
      }),
    ]
    const ctx = setupContext({ chat: makeChat(), runs })
    const imageAttachment = {
      content: "aGVsbG8=",
      mediaType: "image/png",
      name: "draft.png",
      size: 5,
      type: "file" as const,
    }
    const baseDraft = { attachments: [], content: "Check this" }
    const imageDraft = {
      attachments: [imageAttachment],
      content: "Check this",
    }

    const withoutImage = await handleChatContextBreakdownGet(
      ctx,
      baseQuery({ draft: baseDraft }),
    )
    const withImage = await handleChatContextBreakdownGet(
      ctx,
      baseQuery({ draft: imageDraft }),
    )

    const footerDelta =
      Math.ceil(serializeUserMessageContent(imageDraft).length / 4) -
      Math.ceil(serializeUserMessageContent(baseDraft).length / 4)
    expect(withImage.totalTokens - withoutImage.totalTokens).toBe(
      1000 + footerDelta,
    )

    for (const id of ["system", "tools", "messages"] as const) {
      expect(
        withImage.categories.find((category) => category.id === id)?.tokens,
      ).toBe(
        withoutImage.categories.find((category) => category.id === id)?.tokens,
      )
    }
    expect(withImage.categories.find((c) => c.id === "images")?.tokens).toBe(
      (withoutImage.categories.find((c) => c.id === "images")?.tokens ?? 0) +
        1000,
    )
    expect(
      withImage.categories.reduce(
        (total, category) => total + category.tokens,
        0,
      ),
    ).toBe(withImage.totalTokens)
  })

  it("caches tool and instruction resolution briefly with single-flight sharing", async () => {
    vi.useFakeTimers()
    try {
      const ctx = setupContext({ chat: makeChat() })
      const resolveTools = vi.fn(() =>
        Promise.resolve([
          makeTool("mcp__github__search_issues", { group: "github" }),
        ]),
      )
      const resolveInstructions = vi.fn(() =>
        Promise.resolve([
          { source: "mcp__github", text: "Cached instructions" },
        ]),
      )
      ctx.toolset.providers = [{ resolveInstructions, resolveTools }]

      const firstDraft = { attachments: [], content: "First draft" }
      const secondDraft = { attachments: [], content: "Second draft longer" }
      const [reportA, sectionA] = await Promise.all([
        handleChatContextBreakdownGet(ctx, baseQuery({ draft: firstDraft })),
        handleChatContextSectionGet(
          ctx,
          baseQuery({ draft: secondDraft }),
          "draft",
        ),
        handleChatTokenEstimateGet(ctx, "chat-1"),
      ])
      expect(reportA).toBeDefined()
      expect(sectionA.items[0]?.title).toBe("Second draft longer")
      expect(resolveTools).toHaveBeenCalledTimes(1)
      expect(resolveInstructions).toHaveBeenCalledTimes(1)

      // Draft changes bypass the cache and are reflected immediately.
      const draftB = await handleChatContextSectionGet(
        ctx,
        baseQuery({ draft: secondDraft }),
        "draft",
      )
      expect(draftB.items[0]?.title).toBe("Second draft longer")
      expect(resolveTools).toHaveBeenCalledTimes(1)

      vi.advanceTimersByTime(3_000)
      await handleChatContextBreakdownGet(ctx, baseQuery())
      expect(resolveTools).toHaveBeenCalledTimes(2)
      expect(resolveInstructions).toHaveBeenCalledTimes(2)

      // Changing chat settings misses the settings-keyed entry.
      ctx.store.getChatById.mockResolvedValue(
        makeChat({
          settings: {
            tools: [{ enabled: false, name: "read_webpage" }],
          },
        }),
      )
      await handleChatContextBreakdownGet(ctx, baseQuery())
      expect(resolveTools).toHaveBeenCalledTimes(3)
    } finally {
      vi.useRealTimers()
    }
  })

  it("does not cache rejected tool resolutions and isolates different toolsets", async () => {
    const ctxA = setupContext({ chat: makeChat() })
    let failOnce = true
    const resolveToolsA = vi.fn(() => {
      if (failOnce) {
        failOnce = false
        return Promise.reject(new Error("MCP unavailable"))
      }
      return Promise.resolve([
        makeTool("mcp__github__search_issues", { group: "github" }),
      ])
    })
    ctxA.toolset.providers = [{ resolveTools: resolveToolsA }]

    await expect(
      handleChatContextBreakdownGet(ctxA, baseQuery()),
    ).rejects.toThrow("MCP unavailable")
    await expect(
      handleChatContextBreakdownGet(ctxA, baseQuery()),
    ).resolves.toBeDefined()
    expect(resolveToolsA).toHaveBeenCalledTimes(2)

    const ctxB = setupContext({ chat: makeChat() })
    const resolveToolsB = vi.fn(() => Promise.resolve([]))
    ctxB.toolset.providers = [{ resolveTools: resolveToolsB }]
    await handleChatContextBreakdownGet(ctxB, baseQuery())
    expect(resolveToolsB).toHaveBeenCalledTimes(1)
  })
})
