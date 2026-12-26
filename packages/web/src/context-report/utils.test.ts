import type {
  ContextReportImagesSection,
  ContextReportSummary,
} from "@pilot43/protocol"

import { describe, expect, it } from "vitest"

import {
  buildHighlightParts,
  buildImagesReportText,
  buildOverviewReportText,
  buildSystemReportText,
  describeSystemSources,
  formatArgsCompact,
  formatByteSize,
  formatCompactAmount,
  formatSnapshotTime,
  getMcpSettingsUrl,
  getPartNavEntries,
  getWorkspaceSettingsUrl,
  makeSnippet,
  matchesQuery,
  searchContextReport,
  stripUserRequestWrapper,
  truncateCallId,
} from "./utils"

function makeSummary(
  overrides: Partial<ContextReportSummary> = {},
): ContextReportSummary {
  return {
    categories: [
      {
        color: "#d97706",
        id: "tool-results",
        itemCount: 0,
        label: "Tool calls & results",
        percent: 0,
        share: 0,
        tokens: 0,
      },
      {
        color: "#a21caf",
        id: "system",
        itemCount: 1,
        label: "System prompt",
        percent: 100,
        share: 1,
        tokens: 100,
      },
    ],
    chatTitle: "Test chat",
    compactionThreshold: 0.8,
    contextWindow: null,
    freeTokens: null,
    hasMessages: false,
    isGenerating: false,
    isHigh: false,
    isSummarising: false,
    measured: false,
    modelName: "test-model",
    percentOfWindow: null,
    systemSources: [
      {
        cardTitle: "Base instructions",
        chars: 100,
        id: "base",
        kind: "base",
        percentOfSystem: 100,
        shareOfSystem: 1,
        tag: "built into the extension",
        title: "Base instructions",
        tokens: 100,
      },
    ],
    systemTokens: 100,
    totalTokens: 100,
    toolCount: 3,
    windowUsedShare: null,
    workspaceId: null,
    workspaceName: null,
    ...overrides,
  }
}

describe("context report formatting and urls", () => {
  it("formats bytes, amounts, timestamps and snippets", () => {
    expect(formatByteSize(512)).toBe("512 B")
    expect(formatByteSize(2355)).toBe("2.3 KB")
    expect(formatByteSize(312 * 1024)).toBe("312 KB")
    expect(formatArgsCompact('{"url":"https://a.b","n":5}')).toBe(
      '{"url":"https://a.b","n":5}',
    )
    expect(formatCompactAmount(1000)).toBe("1.0k")
    expect(formatCompactAmount(1600)).toBe("1.6k")
    expect(formatCompactAmount(980)).toBe("980")

    const ts = new Date(2026, 11, 24, 9, 5, 30).getTime()
    expect(formatSnapshotTime(ts)).toBe("09:05")

    const snippet = makeSnippet(
      "Annual billing saves 15%. Team includes a usage cap of 5,000 runs per month; extra runs are billed at $4.",
      "usage cap",
      10,
      20,
    )
    expect(snippet).toContain("usage cap")
    expect(snippet.startsWith("…")).toBe(true)
    expect(snippet.endsWith("…")).toBe(true)
  })

  it("matches case-insensitively and strips userRequest wrapper", () => {
    expect(matchesQuery("GitHub", "MCP · github")).toBe(true)
    expect(matchesQuery("xyz", "abc", null, undefined)).toBe(false)
    expect(
      stripUserRequestWrapper("<userRequest>\nHello there\n</userRequest>"),
    ).toBe("Hello there")
    expect(truncateCallId("call_01J9ABCDEFGH")).toBe("call_01J…")
  })

  it("builds settings URLs and highlight parts", () => {
    expect(
      getWorkspaceSettingsUrl(
        "chrome-extension://abc/context-report.html?chatId=1",
        "ws 1",
      ),
    ).toBe("chrome-extension://abc/sidepanel.html#/settings/workspaces/ws%201")
    expect(
      getMcpSettingsUrl("chrome-extension://abc/context-report.html"),
    ).toBe("chrome-extension://abc/sidepanel.html#/settings/mcp")
    expect(buildHighlightParts("usage cap and USAGE CAP", "usage cap")).toEqual(
      [
        { hit: true, start: 0, text: "usage cap" },
        { hit: false, start: 9, text: " and " },
        { hit: true, start: 14, text: "USAGE CAP" },
      ],
    )
  })

  it("orders sidebar part entries with sources nested right after System prompt", () => {
    const entries = getPartNavEntries(makeSummary())
    expect(entries.map((entry) => entry.id)).toEqual([
      "system",
      "source:base",
      "tool-results",
    ])
  })

  it("describes system sources naturally", () => {
    expect(
      describeSystemSources([
        { kind: "base" },
        { kind: "tool" },
        { kind: "tool" },
        { kind: "workspace" },
      ]),
    ).toBe("base instructions, 2 MCP servers and the workspace")

    expect(
      describeSystemSources([
        { kind: "base" },
        { kind: "skills" },
        { kind: "workspace" },
      ]),
    ).toBe("base instructions, the skills catalog and the workspace")
  })

  it("exports exact system text, image descriptions and overview text", () => {
    expect(
      buildSystemReportText({
        chars: 11,
        sources: [],
        text: "System <raw>",
        tokens: 3,
        type: "system",
      }),
    ).toBe("System <raw>")

    const images: ContextReportImagesSection = {
      count: 1,
      items: [
        {
          dataUrl: "data:image/png;base64,SECRETBASE64",
          id: "i1",
          mediaType: "image/png",
          name: "shot.png",
          sizeBytes: 2048,
          sourceLabel: "User upload",
          title: "shot.png",
          tokens: 1000,
        },
      ],
      tokens: 1000,
      tokensPerImage: 1000,
      type: "images",
    }
    const report = buildImagesReportText(images)
    expect(report).toContain("shot.png")
    expect(report).not.toContain("SECRETBASE64")

    expect(buildOverviewReportText(makeSummary())).toMatch(/window unknown/i)
  })
})

describe("searchContextReport", () => {
  it("groups matches by part with target ids and finds system source inner text", () => {
    const result = searchContextReport("usage cap", {
      messages: {
        assistantTokens: 10,
        items: [
          {
            attachmentsTokens: null,
            bucket: "assistant",
            contentText: "Acme has a usage cap of 5k runs.",
            createdAt: 1,
            footerNote: null,
            id: "m1",
            kind: "assistant",
            reasoningText: null,
            roleLabel: "Assistant",
            runLabel: "Run 4",
            subtitle: "",
            title: "",
            tokens: 10,
          },
        ],
        summaryTokens: 0,
        tokens: 10,
        type: "messages",
        userTokens: 0,
      },
      system: {
        chars: 20,
        sources: [
          {
            cardTitle: "MCP · github",
            chars: 20,
            editableLabel: "No",
            id: "tool:mcp__github",
            innerText: "Respect the usage cap for API calls.",
            kind: "tool",
            note: "",
            percentOfSystem: 100,
            rawText:
              "<tool_instructions>\nRespect the usage cap for API calls.\n</tool_instructions>",
            serverKey: "github",
            shareOfSystem: 1,
            sourceTypeLabel: "MCP server",
            tag: "<tool_instructions>",
            title: "MCP · github",
            tokens: 10,
            wrapperOpen: "<tool_instructions>",
          },
        ],
        text: "x",
        tokens: 10,
        type: "system",
      },
    })

    expect(result.totalMatches).toBe(2)
    expect(result.groupCount).toBe(2)
    // Category order: tool-results, tools, messages, attachments, images, draft, system
    expect(result.groups.map((group) => group.partId)).toEqual([
      "messages",
      "system",
    ])
    const sourceMatch = result.groups[1]?.matches[0]
    expect(sourceMatch?.targetNavId).toBe("source:tool:mcp__github")
    expect(sourceMatch?.sourceMode).toBe("inner")
    expect(result.groups[0]?.matches[0]?.title).toBe("Assistant · Run 4")
  })

  it("returns empty groups for blank or non-matching query", () => {
    expect(searchContextReport("   ", {}).totalMatches).toBe(0)
    expect(searchContextReport("nonexistent", {}).groupCount).toBe(0)
  })
})
