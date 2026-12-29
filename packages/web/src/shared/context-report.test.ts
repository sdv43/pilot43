import type { ContextReportChannelMessage } from "@pilot43/protocol"

import { describe, expect, it } from "vitest"

import {
  buildContextReportUrl,
  isContextReportChannelMessage,
  matchesContextReportSnapshot,
  parseContextReportUrl,
  shouldReplyToContextReportHello,
} from "./context-report"

const model = { contextWindow: 200_000, name: "gpt-test", providerId: "openai" }

function snapshotMessage(
  overrides: Partial<
    Extract<ContextReportChannelMessage, { type: "snapshot" }>
  > = {},
): Extract<ContextReportChannelMessage, { type: "snapshot" }> {
  return {
    type: "snapshot",
    chatId: null,
    draft: { attachments: [], content: "draft text" },
    panelId: "panel-a",
    toolsState: {},
    ...overrides,
  }
}

function helloMessage(
  overrides: Partial<
    Extract<ContextReportChannelMessage, { type: "hello" }>
  > = {},
): Extract<ContextReportChannelMessage, { type: "hello" }> {
  return {
    type: "hello",
    chatId: null,
    panelId: "panel-b",
    requestId: "req-1",
    ...overrides,
  }
}

describe("context report URL", () => {
  it("round-trips panelId, workspaceId and chatId", () => {
    const url = buildContextReportUrl("chrome-extension://abc/sidepanel.html", {
      chatId: "chat-1",
      model,
      navId: "draft",
      panelId: "panel-xyz",
      workspaceId: "ws-1",
    })
    const parsed = parseContextReportUrl(new URL(url).search)

    expect(parsed).toEqual({
      chatId: "chat-1",
      model,
      navId: "draft",
      panelId: "panel-xyz",
      workspaceId: "ws-1",
    })
  })

  it("round-trips unsaved chat without chatId and keeps panelId", () => {
    const url = buildContextReportUrl("chrome-extension://abc/sidepanel.html", {
      chatId: null,
      model: { name: "gpt-test", providerId: "openai" },
      panelId: "panel-unsaved",
      workspaceId: "ws-1",
    })
    const parsed = parseContextReportUrl(new URL(url).search)

    expect(parsed.chatId).toBeNull()
    expect(parsed.panelId).toBe("panel-unsaved")
    expect(parsed.workspaceId).toBe("ws-1")
  })

  it("omits panelId when not provided", () => {
    const url = buildContextReportUrl("https://example.com/sidepanel.html", {
      chatId: "chat-1",
      model,
    })

    expect(url).not.toContain("panelId=")
    expect(parseContextReportUrl(new URL(url).search).panelId).toBeUndefined()
  })
})

describe("isContextReportChannelMessage", () => {
  it("accepts valid snapshot and hello messages", () => {
    expect(isContextReportChannelMessage(snapshotMessage())).toBe(true)
    expect(
      isContextReportChannelMessage(snapshotMessage({ workspaceId: "ws-1" })),
    ).toBe(true)
    expect(isContextReportChannelMessage(helloMessage())).toBe(true)
  })

  it("rejects messages with missing or non-string panelId", () => {
    const { panelId: _a, ...noPanelSnapshot } = snapshotMessage()
    const { panelId: _b, ...noPanelHello } = helloMessage()

    expect(isContextReportChannelMessage(noPanelSnapshot)).toBe(false)
    expect(isContextReportChannelMessage(noPanelHello)).toBe(false)
    expect(
      isContextReportChannelMessage(
        snapshotMessage({ panelId: 42 as unknown as string }),
      ),
    ).toBe(false)
    expect(
      isContextReportChannelMessage(
        helloMessage({ panelId: undefined as unknown as string }),
      ),
    ).toBe(false)
  })

  it("validates workspaceId and hello requestId when present", () => {
    expect(
      isContextReportChannelMessage(
        snapshotMessage({ workspaceId: 7 as unknown as string }),
      ),
    ).toBe(false)
    expect(
      isContextReportChannelMessage(
        helloMessage({ requestId: undefined as unknown as string }),
      ),
    ).toBe(false)
  })
})

describe("context report bridge filters", () => {
  it("isolates two unsaved-chat panels with different panelIds", () => {
    const subA = { panelId: "panel-a", workspaceId: "ws-1" }
    const subB = { panelId: "panel-b", workspaceId: "ws-1" }
    const snapA = snapshotMessage({
      panelId: "panel-a",
      chatId: null,
      workspaceId: "ws-1",
    })
    const snapB = snapshotMessage({
      panelId: "panel-b",
      chatId: null,
      workspaceId: "ws-1",
    })

    expect(matchesContextReportSnapshot(subA, snapA)).toBe(true)
    expect(matchesContextReportSnapshot(subA, snapB)).toBe(false)
    expect(matchesContextReportSnapshot(subB, snapB)).toBe(true)
    expect(matchesContextReportSnapshot(subB, snapA)).toBe(false)

    const pubA = { panelId: "panel-a", workspaceId: "ws-1" }
    const helloToA = helloMessage({
      panelId: "panel-a",
      workspaceId: "ws-1",
    })
    const helloToB = helloMessage({
      panelId: "panel-b",
      workspaceId: "ws-1",
    })

    expect(shouldReplyToContextReportHello(pubA, helloToA)).toBe(true)
    expect(shouldReplyToContextReportHello(pubA, helloToB)).toBe(false)
    expect(
      shouldReplyToContextReportHello(
        { panelId: "panel-b", workspaceId: "ws-1" },
        helloToA,
      ),
    ).toBe(false)
  })

  it("follows a matching panelId when chatId changes from null to a saved id", () => {
    const sub = { chatId: null, panelId: "panel-a", workspaceId: "ws-1" }
    const savedSnapshot = snapshotMessage({
      panelId: "panel-a",
      chatId: "chat-created",
      draft: { attachments: [], content: "" },
      workspaceId: "ws-1",
    })

    expect(matchesContextReportSnapshot(sub, savedSnapshot)).toBe(true)
    expect(
      matchesContextReportSnapshot(
        { ...sub, chatId: "chat-created" },
        snapshotMessage({
          panelId: "panel-a",
          chatId: "chat-created",
          workspaceId: "ws-1",
        }),
      ),
    ).toBe(true)
  })

  it("rejects snapshots from another workspace when subscriber workspaceId is set", () => {
    const sub = { panelId: "panel-a", workspaceId: "ws-1" }
    expect(
      matchesContextReportSnapshot(
        sub,
        snapshotMessage({ panelId: "panel-a", workspaceId: "ws-2" }),
      ),
    ).toBe(false)
  })

  it("replies to hello by panelId even when hello carries a stale chatId", () => {
    const pub = { chatId: "chat-new", panelId: "panel-a", workspaceId: "ws-1" }
    expect(
      shouldReplyToContextReportHello(
        pub,
        helloMessage({ panelId: "panel-a", chatId: null, workspaceId: "ws-1" }),
      ),
    ).toBe(true)
    expect(
      shouldReplyToContextReportHello(
        pub,
        helloMessage({
          panelId: "panel-a",
          chatId: null,
          workspaceId: "ws-other",
        }),
      ),
    ).toBe(false)
  })

  it("falls back to chatId matching only when panelId is not subscribed", () => {
    const sub = { chatId: null }
    expect(matchesContextReportSnapshot(sub, snapshotMessage())).toBe(true)
    expect(
      matchesContextReportSnapshot(sub, snapshotMessage({ chatId: "chat-1" })),
    ).toBe(false)
  })
})
