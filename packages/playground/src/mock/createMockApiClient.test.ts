import type { ApiNotification } from "@pilot43/protocol"

import { afterEach, describe, expect, it, vi } from "vitest"

import { createMockClient } from "./createMockApiClient"

afterEach(() => {
  vi.useRealTimers()
})

describe("createMockClient", () => {
  it("serves seeded workspaces and keeps CRUD in memory", async () => {
    const { client } = createMockClient({ latencyMs: 0 })
    const initial = await client.workspaceGet()
    expect(initial.length).toBeGreaterThan(0)

    const created = await client.workspaceCreate({
      name: "Scratch",
      color: "green",
    })
    expect(created.lastSelectedChatId).toBeNull()
    expect(await client.workspaceGet()).toHaveLength(initial.length + 1)

    await client.workspaceDelete(created.id)
    expect(await client.workspaceGet()).toHaveLength(initial.length)
  })

  it("streams a reply through subscribe notifications on send", async () => {
    vi.useFakeTimers()
    const { client } = createMockClient({ latencyMs: 0 })
    const events: ApiNotification[] = []
    const unsubscribe = client.subscribe((event) => events.push(event))

    const result = await client.chatMessageSend(
      "c1",
      { attachments: [], content: "Hello" },
      { name: "gpt-5", providerId: "p1" },
      "w1",
    )
    expect(result.chatId).toBe("c1")

    await vi.advanceTimersByTimeAsync(10_000)
    unsubscribe()

    const streamed = events.filter((e) => e.action === "messageRunStreamed")
    expect(streamed.length).toBeGreaterThan(1)

    const runs = await client.chatMessageRunGet("c1")
    const sent = runs.find((run) => run.id === result.userMessage.messageRunId)
    expect(sent?.status).toBe("completed")
    expect(sent?.assistantMessages.at(-1)?.content).toContain("mock backend")
  })

  it("resolves tool approvals and honours overrides and pending methods", async () => {
    vi.useFakeTimers()
    const { client } = createMockClient({ latencyMs: 0 })
    await client.chatMessageRunAnswer("mr4", "allow_once")
    const runs = await client.chatMessageRunGet("c4")
    expect(runs[0]?.toolApproval).toBeNull()
    expect(runs[0]?.status).toBe("running")
    await vi.advanceTimersByTimeAsync(10_000)

    const custom = createMockClient({
      latencyMs: 0,
      overrides: {
        skillGet: () => Promise.resolve([]),
      },
      pending: ["workspaceGet"],
    })
    expect(await custom.client.skillGet()).toEqual([])

    let settled = false
    void custom.client.workspaceGet().then(() => {
      settled = true
    })
    await Promise.resolve()
    expect(settled).toBe(false)
  })
})
