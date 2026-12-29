import type { MessageRun } from "@pilot43/protocol"

import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Tool } from "../tools/types"

import { createTestContext, type TestContext } from "../test-utils"
import {
  estimateChatTokens,
  handleChatDelete,
  handleChatTokenEstimateGet,
} from "./chat-handlers"
import { resolveSystemAndTools } from "./context-report-tool-cache"
import { estimateRunTokens } from "./message-run-handlers/utils/history-summary"

let ctx: TestContext

function buildRun(overrides?: Partial<MessageRun>): MessageRun {
  return {
    id: "run",
    chatId: "chat",
    createdAt: Date.now(),
    userMessage: {
      id: "user",
      role: "user",
      messageRunId: "run",
      content: "hello",
      createdAt: Date.now(),
      attachments: [],
      tokenCount: 100,
    },
    assistantMessages: [],
    ...overrides,
  } as MessageRun
}

beforeEach(() => {
  vi.clearAllMocks()
  ctx = createTestContext()
})

describe("handleChatTokenEstimateGet", () => {
  it("returns null when chatId is missing", async () => {
    expect(await handleChatTokenEstimateGet(ctx, null)).toBeNull()
    expect(await handleChatTokenEstimateGet(ctx, undefined)).toBeNull()
  })

  it("returns null when there are no message runs", async () => {
    vi.mocked(ctx.store.getMessageRunsByChat).mockResolvedValue([])

    expect(await handleChatTokenEstimateGet(ctx, "chat")).toBeNull()
  })

  it("combines last promptTokens with assistant reply tokens", async () => {
    vi.mocked(ctx.store.getMessageRunsByChat).mockResolvedValue([
      buildRun({
        userMessage: {
          id: "user-1",
          role: "user",
          messageRunId: "run",
          content: "first",
          createdAt: Date.now(),
          attachments: [],
          tokenCount: 50,
        },
        assistantMessages: [
          {
            id: "assistant-1",
            role: "assistant",
            messageRunId: "run",
            content: "first answer",
            createdAt: Date.now(),
            tools: [],
            tokenCount: 7,
          },
        ],
      }),
      buildRun({
        id: "run-2",
        userMessage: {
          id: "user-2",
          role: "user",
          messageRunId: "run-2",
          content: "second",
          createdAt: Date.now(),
          attachments: [],
          tokenCount: 100,
        },
        assistantMessages: [
          {
            id: "assistant-2",
            role: "assistant",
            messageRunId: "run-2",
            content: "second answer",
            createdAt: Date.now(),
            tools: [],
            tokenCount: 11,
          },
        ],
      }),
    ])

    // Last run: promptTokens 100 + assistant tokens 11
    expect(await handleChatTokenEstimateGet(ctx, "chat")).toBe(111)
  })

  it("falls back to the closest previous run with a token count", async () => {
    vi.mocked(ctx.store.getMessageRunsByChat).mockResolvedValue([
      buildRun({
        userMessage: {
          id: "user-1",
          role: "user",
          messageRunId: "run",
          content: "first",
          createdAt: Date.now(),
          attachments: [],
          tokenCount: 50,
        },
        assistantMessages: [],
      }),
      buildRun({
        id: "run-2",
        userMessage: {
          id: "user-2",
          role: "user",
          messageRunId: "run-2",
          content: "second",
          createdAt: Date.now(),
          attachments: [],
          // tokenCount undefined: pending or failed run
        },
        assistantMessages: [],
      }),
    ])

    expect(await handleChatTokenEstimateGet(ctx, "chat")).toBe(50)
  })

  it("returns null when no run has a token count", async () => {
    vi.mocked(ctx.store.getMessageRunsByChat).mockResolvedValue([
      buildRun({
        userMessage: {
          id: "user-1",
          role: "user",
          messageRunId: "run",
          content: "first",
          createdAt: Date.now(),
          attachments: [],
        },
        assistantMessages: [],
      }),
    ])

    expect(await handleChatTokenEstimateGet(ctx, "chat")).toBeNull()
  })

  it("sums all assistant messages of the last run", async () => {
    vi.mocked(ctx.store.getMessageRunsByChat).mockResolvedValue([
      buildRun({
        userMessage: {
          id: "user-1",
          role: "user",
          messageRunId: "run",
          content: "first",
          createdAt: Date.now(),
          attachments: [],
          tokenCount: 200,
        },
        assistantMessages: [
          {
            id: "assistant-1",
            role: "assistant",
            messageRunId: "run",
            content: "part one",
            createdAt: Date.now(),
            tools: [],
            tokenCount: 5,
          },
          {
            id: "assistant-2",
            role: "assistant",
            messageRunId: "run",
            content: "part two",
            createdAt: Date.now(),
            tools: [],
            tokenCount: 9,
          },
        ],
      }),
    ])

    expect(await handleChatTokenEstimateGet(ctx, "chat")).toBe(214)
  })
  it("uses the latest measured request so tool results are counted", async () => {
    vi.mocked(ctx.store.getMessageRunsByChat).mockResolvedValue([
      buildRun({
        userMessage: {
          id: "user-1",
          role: "user",
          messageRunId: "run",
          content: "fetch the page",
          createdAt: Date.now(),
          attachments: [],
          tokenCount: 100,
        },
        assistantMessages: [
          {
            id: "assistant-1",
            role: "assistant",
            messageRunId: "run",
            content: "",
            createdAt: Date.now(),
            promptTokens: 100,
            tools: [],
            tokenCount: 10,
          },
          {
            id: "assistant-2",
            role: "assistant",
            messageRunId: "run",
            content: "summary",
            createdAt: Date.now(),
            // The second request carries the fetched page.
            promptTokens: 2_400,
            tools: [],
            tokenCount: 30,
          },
        ],
      }),
      buildRun({
        id: "run-2",
        userMessage: {
          id: "user-2",
          role: "user",
          messageRunId: "run-2",
          content: "pending",
          createdAt: Date.now(),
          attachments: [],
        },
        assistantMessages: [],
      }),
    ])

    expect(await handleChatTokenEstimateGet(ctx, "chat")).toBe(2_430)
  })

  it("includes system and tool tokens after a summary covers all runs", async () => {
    const createdAt = 1000
    const runs = [
      buildRun({
        createdAt,
        id: "run-1",
        userMessage: {
          attachments: [],
          content: "compact me",
          createdAt,
          id: "user-1",
          messageRunId: "run-1",
          role: "user",
        },
        assistantMessages: [
          {
            content: "reply",
            createdAt: createdAt + 10,
            id: "a-1",
            messageRunId: "run-1",
            promptTokens: 80_000,
            role: "assistant",
            tokenCount: 20,
            tools: [],
          },
        ],
      }),
    ]
    const chat = {
      historySummary: {
        content: "Summary",
        createdAt: 2000,
        throughRunId: "run-1",
        tokenCount: 4,
      },
      id: "chat",
      settings: { tools: [] },
      title: "Chat",
      workspaceId: "ws-1",
    }
    vi.mocked(ctx.store.getChatById).mockResolvedValue(chat)
    vi.mocked(ctx.store.getMessageRunsByChat).mockResolvedValue(runs)
    vi.mocked(ctx.store.getAllSkills).mockResolvedValue([])

    const fakeTool: Tool = {
      definition: { description: "Fetch a page", id: "fetch", name: "fetch" },
      execute: vi.fn(),
      inputSchema: {
        additionalProperties: false,
        properties: {},
        required: [],
        type: "object",
      },
    }
    const resolveTools = vi.fn(() => Promise.resolve([]))
    ctx.toolset = {
      providers: [{ resolveTools }],
      tools: [fakeTool],
    }

    const expectedSystemAndTools = (
      await resolveSystemAndTools(ctx, chat, undefined)
    ).systemAndToolsTokens
    expect(expectedSystemAndTools).toBeGreaterThan(0)

    const estimate = await handleChatTokenEstimateGet(ctx, "chat")
    expect(estimate).toBe(4 + expectedSystemAndTools)
    expect(resolveTools).toHaveBeenCalledTimes(1)
  })

  it("does not resolve tools when the estimate does not use a summary fallback", async () => {
    const runs = [
      buildRun({
        assistantMessages: [
          {
            content: "reply",
            createdAt: 2000,
            id: "a1",
            messageRunId: "run-1",
            promptTokens: 90_000,
            role: "assistant",
            tools: [],
          },
        ],
        id: "run-1",
      }),
    ]
    vi.mocked(ctx.store.getMessageRunsByChat).mockResolvedValue(runs)

    const resolveTools = vi.fn(() => Promise.resolve([]))
    ctx.toolset = { providers: [{ resolveTools }], tools: [] }

    expect(await handleChatTokenEstimateGet(ctx, "chat")).toBe(90_000)
    expect(resolveTools).not.toHaveBeenCalled()
  })
})

describe("estimateChatTokens with a history summary", () => {
  const summary = {
    content: "Summary",
    createdAt: 1000,
    throughRunId: "run-1",
    tokenCount: 500,
  }

  function reply(id: string, createdAt: number, promptTokens: number) {
    return {
      content: "x".repeat(400),
      createdAt,
      id,
      messageRunId: "run",
      promptTokens,
      role: "assistant" as const,
      tokenCount: 100,
      tools: [],
    }
  }

  it("estimates the summary and later runs until a request is measured after it", () => {
    const runs = [
      buildRun({ assistantMessages: [reply("a1", 10, 90_000)], id: "run-1" }),
      buildRun({ assistantMessages: [reply("a2", 20, 95_000)], id: "run-2" }),
    ]

    // Measurements of the requests before the summary are ignored.
    expect(estimateChatTokens(runs, summary)).toBe(
      500 + estimateRunTokens(runs[1]),
    )
    expect(estimateRunTokens(runs[1])).toBeGreaterThan(100)
  })

  it("uses requests measured after the summary", () => {
    const runs = [
      buildRun({ assistantMessages: [reply("a1", 10, 90_000)], id: "run-1" }),
      buildRun({ assistantMessages: [reply("a2", 2000, 1200)], id: "run-2" }),
    ]

    expect(estimateChatTokens(runs, summary)).toBe(1300)
  })

  it("adds systemAndToolsTokens in the summary estimate branch only", () => {
    const summaryRuns = [
      buildRun({ assistantMessages: [reply("a1", 10, 90_000)], id: "run-1" }),
      buildRun({ assistantMessages: [reply("a2", 20, 95_000)], id: "run-2" }),
    ]

    expect(estimateChatTokens(summaryRuns, summary, 1500)).toBe(
      500 + 1500 + estimateRunTokens(summaryRuns[1]),
    )

    const measuredRuns = [
      buildRun({ assistantMessages: [reply("a1", 10, 90_000)], id: "run-1" }),
      buildRun({ assistantMessages: [reply("a2", 2000, 1200)], id: "run-2" }),
    ]

    expect(estimateChatTokens(measuredRuns, summary, 1500)).toBe(1300)
  })
})

describe("handleChatDelete", () => {
  it("deletes message runs, generated files and the chat itself", async () => {
    vi.mocked(ctx.store.getMessageRunsByChat).mockResolvedValue([])

    await handleChatDelete(ctx, "chat")

    expect(ctx.store.deleteMessageRunsByChat).toHaveBeenCalledWith("chat")
    expect(ctx.store.deleteGeneratedFilesByChat).toHaveBeenCalledWith("chat")
    expect(ctx.store.deleteChat).toHaveBeenCalledWith("chat")
  })
})
