import { describe, expect, it } from "vitest"

import {
  formatContextReportSectionParam,
  parseContextReportSectionParam,
} from "./context-report"
import {
  serializeUserMessageContent,
  serializeUserMessageParts,
} from "./message-content"

describe("context report section URL params", () => {
  it("round-trips every nav id through the section query param", () => {
    const navIds = [
      "overview",
      "system",
      "source:base",
      "source:tool:mcp__github",
      "source:workspace",
      "tool-results",
      "tools",
      "messages",
      "attachments",
      "images",
      "draft",
    ] as const

    for (const navId of navIds) {
      expect(
        parseContextReportSectionParam(formatContextReportSectionParam(navId)),
      ).toBe(navId)
    }
  })

  it("falls back to overview for unknown or missing params", () => {
    expect(parseContextReportSectionParam(null)).toBe("overview")
    expect(parseContextReportSectionParam("")).toBe("overview")
    expect(parseContextReportSectionParam("unknown")).toBe("overview")
    expect(parseContextReportSectionParam("system/")).toBe("system")
  })
})

describe("serializeUserMessageParts", () => {
  const attachment = {
    content: "line 1\nline 2",
    mediaType: "text/plain",
    name: "notes.txt",
    size: 14,
    type: "file" as const,
  }

  it("matches serializeUserMessageContent across payload shapes", () => {
    const payloads = [
      { attachments: [], content: "Hello" },
      { attachments: [], content: "" },
      {
        attachments: [attachment],
        content: "Check #file:notes.txt",
        attachmentReferences: [
          { attachmentIndex: 0, end: 17, id: "file:notes.txt", start: 6 },
        ],
      },
      { attachments: [attachment], content: "" },
      {
        attachments: [
          {
            byline: null,
            content: null,
            dir: null,
            excerpt: null,
            id: 7,
            lang: null,
            length: 9,
            publishedTime: null,
            siteName: null,
            title: "Docs",
            type: "page-content" as const,
            url: "https://example.com/docs",
            textContent: "Page body",
          },
        ],
        content: "Summarize",
      },
    ]

    for (const payload of payloads) {
      const parts = serializeUserMessageParts(payload)
      expect(parts.text).toBe(serializeUserMessageContent(payload))
    }
  })

  it("separates attachment XML blocks from the user request block", () => {
    const parts = serializeUserMessageParts({
      attachments: [attachment],
      content: "Read notes.txt",
    })

    expect(parts.attachmentParts).toHaveLength(1)
    expect(parts.attachmentParts[0]?.text).toContain('type="file"')
    expect(parts.requestBlock).toBe(
      "<userRequest>\nRead notes.txt\n</userRequest>",
    )
    expect(parts.text).toBe(`${parts.attachmentsText}\n\n${parts.requestBlock}`)
  })

  it("expands legacy slash commands consistently in both outputs", () => {
    const commands = [{ legacyCommandName: "sum", text: "Summarize this:" }]
    const payload = {
      attachments: [attachment],
      content: "/sum briefly",
    }

    const parts = serializeUserMessageParts(payload, commands)
    expect(parts.text).toBe(serializeUserMessageContent(payload, commands))
    expect(parts.requestBlock).toContain("Summarize this:")
    expect(parts.requestBlock).toContain("briefly")
  })
})
