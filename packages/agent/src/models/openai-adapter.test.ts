import { beforeEach, describe, expect, it, vi } from "vitest"

import type { ChatMessage, StreamChunk } from "./types"

const mocks = vi.hoisted(() => ({ create: vi.fn() }))

vi.mock("openai", () => ({
  default: class {
    chat = { completions: { create: mocks.create } }
  },
}))

import { OpenAIAdapter } from "./openai-adapter"

const messages: ChatMessage[] = [{ content: "Hi", role: "user" }]

function createAdapter() {
  return new OpenAIAdapter(
    {
      id: "provider-1",
      name: "OpenAI",
      settings: { apiKey: "sk" },
      type: "openai",
    } as never,
    "gpt-4o",
  )
}

beforeEach(() => {
  mocks.create.mockReset()
  mocks.create.mockResolvedValue({
    async *[Symbol.asyncIterator]() {
      await Promise.resolve()
      yield {
        choices: [{ delta: { content: "Hello" }, finish_reason: "stop" }],
        usage: { completion_tokens: 1, prompt_tokens: 1 },
      }
    },
  })
})

describe("OpenAIAdapter chat options", () => {
  it("disables SDK retries and passes the abort signal", async () => {
    const controller = new AbortController()
    const chunks: StreamChunk[] = []

    for await (const chunk of createAdapter().chat(messages, {
      signal: controller.signal,
    })) {
      chunks.push(chunk)
    }

    expect(chunks.at(-1)?.done).toBe(true)
    expect(mocks.create).toHaveBeenCalledTimes(1)
    expect(mocks.create.mock.calls[0][1]).toEqual({
      maxRetries: 0,
      signal: controller.signal,
    })
  })

  it("passes maxRetries: 0 even without a signal", async () => {
    for await (const chunk of createAdapter().chat(messages)) {
      void chunk
    }

    expect(mocks.create.mock.calls[0][1]).toEqual({ maxRetries: 0 })
  })
})
