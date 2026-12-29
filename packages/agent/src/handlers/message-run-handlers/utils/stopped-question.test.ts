import type { Chat, MessageAssistant, MessageRun } from "@pilot43/protocol"

import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Toolset } from "../../../tools/types"

const mocks = vi.hoisted(() => ({
  createModelAdapter: vi.fn(),
  registerAbortController: vi.fn(),
  unregisterAbortController: vi.fn(),
  waitForMessageRunAnswer: vi.fn(),
}))

vi.mock("../../../models", () => ({
  createModelAdapter: mocks.createModelAdapter,
}))

vi.mock("./abort-registry", () => ({
  registerAbortController: mocks.registerAbortController,
  unregisterAbortController: mocks.unregisterAbortController,
}))

vi.mock("./await-registry", () => ({
  resolveMessageRunAnswer: vi.fn(),
  waitForMessageRunAnswer: mocks.waitForMessageRunAnswer,
}))

import { createTestContext, type TestContext } from "../../../test-utils"
import { askFollowupQuestionTool } from "../../../tools/executors"
import { interruptedToolResult } from "../../../tools/runtime"
import { buildConversationHistory } from "./chat-history"
import { generateResponse } from "./generateResponse"

const chatId = "chat-1"
const messageRunId = "run-1"
const provider = {
  id: "provider-1",
  name: "OpenAI",
  settings: { apiKey: "secret" },
  type: "openai",
}

const chat: Chat = {
  createdAt: 1,
  id: chatId,
  settings: { tools: [] },
  title: "Example chat",
  updatedAt: 1,
  workspaceId: "workspace-1",
}

const askQuestionArguments = JSON.stringify({
  follow_up: [{ text: "Yes" }],
  question: "Proceed?",
})

let ctx: TestContext
let messageRun: MessageRun

beforeEach(() => {
  vi.clearAllMocks()

  const toolset: Toolset = {
    providers: [],
    tools: [askFollowupQuestionTool],
  }
  ctx = createTestContext({ toolset })

  messageRun = {
    assistantMessages: [],
    chatId,
    createdAt: 1,
    error: null,
    id: messageRunId,
    modelMeta: { name: "gpt-4", provider: provider.id, settings: {} },
    status: "pending",
    updatedAt: 1,
    userMessage: {
      attachments: [],
      content: "Hello",
      createdAt: 1,
      id: "user-1",
      messageRunId,
      role: "user",
    },
  }

  ctx.store.getAllPrompts.mockResolvedValue([])
  ctx.store.getAllSkills.mockResolvedValue([])
  ctx.store.getAppSettings.mockResolvedValue({ id: "app" } as never)
  ctx.store.getChatById.mockResolvedValue(chat)
  ctx.store.getMessageRunById.mockResolvedValue(messageRun)
  ctx.store.getMessageRunsByChat.mockResolvedValue([messageRun])
  ctx.store.getWorkspaceById.mockResolvedValue(undefined)
  ctx.store.updateMessageRun.mockImplementation((run) => Promise.resolve(run))

  mocks.waitForMessageRunAnswer.mockResolvedValue({ text: "answer" })
  mocks.registerAbortController.mockImplementation(
    (_id, controller: AbortController) => controller.signal,
  )
})

describe("stopped clarifying question", () => {
  it("records an interrupted result and sends ok:false to the model in history", async () => {
    let runController: AbortController | undefined

    mocks.createModelAdapter.mockReturnValue({
      chat: function* () {
        yield {
          content: "",
          done: true,
          toolCalls: [
            {
              arguments: askQuestionArguments,
              name: "ask_followup_question",
            },
          ],
        }
      },
    })
    mocks.registerAbortController.mockImplementationOnce(
      (_id, controller: AbortController) => {
        runController = controller
        return controller.signal
      },
    )
    mocks.waitForMessageRunAnswer.mockImplementationOnce(() => {
      runController?.abort()
      return Promise.resolve({ text: "still waiting" })
    })

    await generateResponse(
      ctx,
      chatId,
      messageRunId,
      "gpt-4",
      provider as never,
    )

    expect(messageRun.status).toBe("stopped")
    expect(mocks.createModelAdapter).toHaveBeenCalledTimes(1)

    const lastPersisted = ctx.store.updateMessageRun.mock.lastCall?.[0]
    expect(lastPersisted).toBeDefined()
    const tools = (lastPersisted?.assistantMessages ?? [])
      .filter((entry): entry is MessageAssistant => entry.role === "assistant")
      .flatMap((entry) => entry.tools)
    expect(tools).toHaveLength(1)
    expect(tools[0].status).toBe("failed")
    expect(tools[0].result).toEqual(interruptedToolResult)
    expect(tools[0].result?.ok).toBe(false)
    expect(tools[0].result).not.toHaveProperty("awaitingInput")

    const history = buildConversationHistory(
      "System prompt",
      [lastPersisted!],
      chat,
      [],
    )
    const toolMessages = history.filter((message) => message.role === "tool")
    expect(toolMessages).toHaveLength(1)
    const serialized = JSON.parse(toolMessages[0].content) as Record<
      string,
      unknown
    >
    expect(serialized).toEqual(interruptedToolResult)
    expect(serialized.ok).toBe(false)
    expect(serialized).not.toHaveProperty("awaitingInput")
  })
})
