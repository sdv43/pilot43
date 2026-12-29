import type { MessageRun, ToolPermission } from "@pilot43/protocol"

import { continuationAnswerContinue } from "@pilot43/protocol"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { AgentContext } from "../../context"
import type { ChatMessage, StreamChunk } from "../../models"
import type { ModelProvider } from "../../storage"
import type { ToolResult } from "../../tools/types"

import { createAgentStore, createMemoryStorage } from "../../storage"
import { interruptedToolResult } from "../../tools/runtime"
import { handleChatDelete } from "../chat-handlers"
import { handleChatMessageRunAnswer } from "./handleChatMessageRunAnswer"
import { handleChatMessageRunDelete } from "./handleChatMessageRunDelete"
import { handleChatMessageRunDeleteAfter } from "./handleChatMessageRunDeleteAfter"
import { handleChatMessageRunRetry } from "./handleChatMessageRunRetry"
import { handleChatMessageRunStop } from "./handleChatMessageRunStop"
import { generateResponse } from "./utils/generateResponse"
import { maxProviderRetries } from "./utils/provider-errors"

// Runs the generation loop with the real registries, history and storage;
// only the model is fake.
const mocks = vi.hoisted(() => ({
  chat: vi.fn(),
  execute: vi.fn<() => Promise<ToolResult>>(),
}))

vi.mock("../../models", () => ({
  createModelAdapter: () => ({ chat: mocks.chat }),
}))

let ctx: AgentContext
let chatId: string
let provider: ModelProvider

/** Replies of the model, one per request. */
function mockReplies(...replies: Partial<StreamChunk>[]) {
  for (const reply of replies) {
    mocks.chat.mockImplementationOnce(function* () {
      yield { content: "", done: true, ...reply }
    })
  }
}

function toolCalls(...ids: string[]) {
  return {
    toolCalls: ids.map((id) => ({
      arguments: JSON.stringify({ value: id }),
      id,
      name: "lookup",
    })),
  }
}

async function setUp(permission: ToolPermission = "allow") {
  const workspace = await ctx.store.createWorkspace({
    name: "Work",
    toolPermissions: { builtin: { level: permission } },
  })
  const chat = await ctx.store.createChat(workspace.id, "Chat", { tools: [] })

  chatId = chat.id
  provider = await ctx.store.createModelProvider({
    name: "OpenAI",
    settings: { apiKey: "sk" },
    type: "openai",
  } as never)
}

async function createRun(id: string, overrides: Partial<MessageRun> = {}) {
  return await ctx.store.createMessageRun({
    assistantMessages: [],
    chatId,
    createdAt: 1,
    error: null,
    id,
    modelMeta: { name: "m", provider: provider.id, settings: {} },
    status: "pending",
    updatedAt: 1,
    userMessage: {
      attachments: [],
      content: "Hi",
      createdAt: 1,
      id: `user-${id}`,
      messageRunId: id,
      role: "user",
    },
    ...overrides,
  })
}

const generate = (id: string) =>
  generateResponse(ctx, chatId, id, "m", provider)

const getRun = (id: string) => ctx.store.getMessageRunById(id)

beforeEach(() => {
  mocks.chat.mockReset()
  mocks.execute.mockReset()
  mocks.execute.mockResolvedValue({ ok: true })
  ctx = {
    notifier: { notify: vi.fn() },
    store: createAgentStore(createMemoryStorage()),
    systemPrompt: () => "",
    toolset: {
      providers: [],
      tools: [
        {
          definition: { description: "", id: "lookup", name: "lookup" },
          execute: mocks.execute,
          inputSchema: {
            additionalProperties: false,
            properties: { value: { description: "", type: "string" } },
            required: [],
            type: "object",
          },
        },
      ],
    },
  }
})

describe("a run whose tool ignores the abort", () => {
  let generation: Promise<void>

  beforeEach(async () => {
    await setUp()
    await createRun("run-0", { status: "completed" })
    await createRun("run-1", { createdAt: 2 })
    mocks.execute.mockReturnValue(new Promise(() => {}))
    mockReplies({ content: "Old", ...toolCalls("call-1") })
    generation = generate("run-1")
    await vi.waitFor(() => {
      expect(mocks.execute).toHaveBeenCalled()
    })
  })

  it("stops right away and records the call as interrupted", async () => {
    await handleChatMessageRunStop(ctx, "run-1")
    await generation

    expect(await getRun("run-1")).toMatchObject({
      assistantMessages: [
        {
          content: "Old",
          tools: [{ result: interruptedToolResult, status: "failed" }],
        },
      ],
      status: "stopped",
    })
    expect((await ctx.store.getChatById(chatId))?.isGenerating).toBe(false)
  })

  it("does not overwrite the reply of a retry after the stop", async () => {
    mockReplies({ content: "New" })

    await handleChatMessageRunStop(ctx, "run-1")
    await handleChatMessageRunRetry(ctx, "run-1")
    await generation

    expect(await getRun("run-1")).toMatchObject({
      assistantMessages: [{ content: "New" }],
      status: "completed",
    })
  })

  it.each([
    ["the run", () => handleChatMessageRunDelete(ctx, "run-1")],
    [
      "the runs after another",
      () => handleChatMessageRunDeleteAfter(ctx, "run-0"),
    ],
    ["the chat", () => handleChatDelete(ctx, chatId)],
  ])("stays deleted after deleting %s", async (_name, remove) => {
    await remove()
    await generation

    expect(await getRun("run-1")).toBeUndefined()
  })
})

describe("stopping a run that waits for approval", () => {
  it("ends it without showing the approvals still queued", async () => {
    await setUp("ask")
    await createRun("run-1")
    mockReplies(toolCalls("call-1", "call-2"))
    const generation = generate("run-1")
    await vi.waitFor(async () => {
      expect((await getRun("run-1"))?.status).toBe("awaiting_input")
    })

    await handleChatMessageRunStop(ctx, "run-1")
    await generation

    expect(await getRun("run-1")).toMatchObject({
      status: "stopped",
      toolApproval: null,
    })
    expect(mocks.execute).not.toHaveBeenCalled()
  })
})

describe("a long run", () => {
  it.each([
    ["large", 40_000],
    ["smaller than the usual share of tool results", 8000],
  ])(
    "stays within a context window that is %s",
    async (_name, contextWindow) => {
      const roundTrips = 20
      let requests = 0

      await setUp()
      await createRun("run-1", {
        modelMeta: {
          contextWindow,
          name: "m",
          provider: provider.id,
          settings: {},
        },
      })
      mocks.execute.mockResolvedValue({ ok: true, text: "x".repeat(20_000) })
      mocks.chat.mockImplementation(function* (messages: ChatMessage[]) {
        if (JSON.stringify(messages).length / 4 > contextWindow) {
          throw new Error("maximum context length exceeded")
        }

        requests += 1
        yield {
          content: "",
          done: true,
          ...(requests <= roundTrips ? toolCalls(`call-${requests}`) : {}),
        }
      })

      await generate("run-1")

      expect(await getRun("run-1")).toMatchObject({
        error: null,
        status: "completed",
      })
      expect(mocks.execute).toHaveBeenCalledTimes(roundTrips)
    },
  )
})

describe("a request that fails mid-reply", () => {
  beforeEach(async () => {
    await setUp()
    await createRun("run-1")
  })

  it("replaces the partial reply when it is retried", async () => {
    mocks.chat.mockImplementationOnce(function* () {
      yield { content: "Partial", done: false }
      throw Object.assign(new Error("Overloaded"), {
        headers: { "retry-after": "0" },
        status: 529,
      })
    })
    mockReplies({ content: "Full" })

    await generate("run-1")

    expect(
      (await getRun("run-1"))?.assistantMessages.map(({ content }) => content),
    ).toEqual(["Full"])
  })

  it("fails the run when the connection is aborted, not the user", async () => {
    // eslint-disable-next-line require-yield
    mocks.chat.mockImplementationOnce(function* () {
      throw new Error("The connection was aborted")
    })

    await generate("run-1")

    expect(await getRun("run-1")).toMatchObject({
      error: "The connection was aborted",
      status: "failed",
    })
  })

  it("keeps all text streamed before an error", async () => {
    mocks.chat.mockImplementationOnce(function* () {
      yield { content: "Hello", done: false }
      yield { content: " world", done: false }
      throw new Error("Bad request")
    })

    await generate("run-1")

    expect(await getRun("run-1")).toMatchObject({
      assistantMessages: [{ content: "Hello world" }],
      error: "Bad request",
      status: "failed",
    })
  })

  it("gives up on server errors with the provider's message", async () => {
    mocks.chat.mockImplementation(
      // eslint-disable-next-line require-yield
      function* () {
        throw Object.assign(new Error("502 Bad gateway"), {
          headers: { "retry-after": "0" },
          status: 502,
        })
      },
    )

    await generate("run-1")

    expect(mocks.chat).toHaveBeenCalledTimes(maxProviderRetries + 1)
    expect(await getRun("run-1")).toMatchObject({
      assistantMessages: [],
      error: "502 Bad gateway",
      status: "failed",
    })
  })

  it("retries a lost connection once the provider has replied", async () => {
    mockReplies(toolCalls("call-1"))
    // eslint-disable-next-line require-yield
    mocks.chat.mockImplementationOnce(function* () {
      throw new TypeError("Failed to fetch")
    })
    mockReplies({ content: "Done" })
    const generation = generate("run-1")
    await vi.waitFor(async () => {
      expect((await getRun("run-1"))?.continuationPrompt).toMatchObject({
        attempt: 1,
        message: "OpenAI: connection lost",
      })
    })

    await handleChatMessageRunAnswer(ctx, "run-1", continuationAnswerContinue)
    await generation

    expect(await getRun("run-1")).toMatchObject({
      assistantMessages: [{ tools: [{ id: "call-1" }] }, { content: "Done" }],
      status: "completed",
    })
  })

  it("keeps retrying connection losses after a partial reply was removed", async () => {
    mocks.chat.mockImplementationOnce(function* () {
      yield { content: "Partial", done: false }
      throw new Error("Connection error.")
    })
    mocks.chat.mockImplementationOnce(
      // eslint-disable-next-line require-yield
      function* () {
        throw new Error("Connection error.")
      },
    )
    mockReplies({ content: "Full" })
    const generation = generate("run-1")

    for (const attempt of [1, 2]) {
      await vi.waitFor(async () => {
        expect((await getRun("run-1"))?.continuationPrompt).toMatchObject({
          attempt,
        })
      })
      await handleChatMessageRunAnswer(ctx, "run-1", continuationAnswerContinue)
    }
    await generation

    expect(mocks.chat).toHaveBeenCalledTimes(3)
    expect(await getRun("run-1")).toMatchObject({
      assistantMessages: [{ content: "Full" }],
      error: null,
      status: "completed",
    })
  })

  it("gives up after all connection retries once a reply has started", async () => {
    let attempt = 0
    mocks.chat.mockImplementation(function* () {
      attempt += 1

      if (attempt === 1) {
        yield { content: "Partial", done: false }
      }

      throw new Error("Connection error.")
    })
    const generation = generate("run-1")

    for (let retry = 1; retry <= maxProviderRetries; retry += 1) {
      await vi.waitFor(async () => {
        expect((await getRun("run-1"))?.continuationPrompt).toMatchObject({
          attempt: retry,
        })
      })
      await handleChatMessageRunAnswer(ctx, "run-1", continuationAnswerContinue)
    }
    await generation

    expect(mocks.chat).toHaveBeenCalledTimes(maxProviderRetries + 1)
    expect(await getRun("run-1")).toMatchObject({
      assistantMessages: [],
      error: "Connection error.",
      status: "failed",
    })
  })
})

describe("an empty reply", () => {
  beforeEach(async () => {
    await setUp()
    await createRun("run-1")
  })

  it("fails a run that has nothing to show", async () => {
    mockReplies({ thoughts: "Hmm" })

    await generate("run-1")

    expect(await getRun("run-1")).toMatchObject({
      error: "The model returned an empty reply.",
      status: "failed",
    })
  })

  it("completes a run whose tools did the work", async () => {
    mockReplies(toolCalls("call-1"), {})

    await generate("run-1")

    expect((await getRun("run-1"))?.status).toBe("completed")
  })
})
