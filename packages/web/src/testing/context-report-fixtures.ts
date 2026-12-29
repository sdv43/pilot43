import type {
  Chat,
  ContextReportCategoryId,
  ContextReportCategorySummary,
  ContextReportMessageItem,
  ContextReportSectionMap,
  ContextReportSummary,
  ContextReportSystemSource,
  ContextReportToolCallItem,
} from "@pilot43/protocol"

/** Splits `total` proportionally to `weights` so integer parts sum to `total`. */
export function splitExact(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0)
  const raw = weights.map((w) => (sum > 0 ? (w / sum) * total : 0))
  const out = raw.map((v) => Math.floor(v))
  let rem = total - out.reduce((a, b) => a + b, 0)
  const order = raw
    .map((value, index) => ({ frac: value - Math.floor(value), index }))
    .sort((a, b) => b.frac - a.frac || a.index - b.index)
  let cursor = 0
  while (rem > 0 && order.length > 0) {
    const idx = order[cursor % order.length].index
    if (weights[idx] > 0) {
      out[idx] = out[idx] + 1
      rem -= 1
    }
    cursor += 1
  }
  return out
}

const categoryMeta: {
  color: string
  id: ContextReportCategoryId
  label: string
}[] = [
  { color: "#d97706", id: "tool-results", label: "Tool calls & results" },
  { color: "#2563eb", id: "tools", label: "Tools & schemas" },
  { color: "#15a34a", id: "messages", label: "Messages & summary" },
  { color: "#0891b2", id: "attachments", label: "Attachments in chat" },
  { color: "#e11d48", id: "images", label: "Images" },
  { color: "#52525b", id: "draft", label: "Draft & attachments" },
  { color: "#a21caf", id: "system", label: "System prompt" },
]

export function buildCategories(
  tokenList: [number, number, number, number, number, number, number],
  imageCount = 6,
): ContextReportCategorySummary[] {
  const percents = splitExact(100, tokenList)
  return categoryMeta.map((meta, i) => {
    const tokens = tokenList[i] ?? 0
    return {
      color: meta.color,
      id: meta.id,
      itemCount: tokens > 0 ? 1 : 0,
      label:
        meta.id === "images" && imageCount > 0
          ? `Images (${imageCount})`
          : meta.label,
      percent: percents[i] ?? 0,
      share: tokens / 68_400,
      tokens,
    }
  })
}

const baseInner = [
  "You are assisting a user from a Google Chrome extension that opens in the browser side panel.",
  "The user can attach extra context from the active tab, including page snapshots, selected text, and files.",
  "When a user message contains an <attachments> block, each <attachment> entry can be referenced from the <userRequest> body with #<attachment-id>.",
  "The same attachment may be referenced multiple times; each reference points to the same attached content.",
  "Treat attached page content as a snapshot captured when the user sent the message, and treat selection attachments as the user's exact highlighted text.",
  "When MCP servers are enabled, first use list_mcp_resources to discover available server resources before claiming the server has no relevant data.",
  "Prefer the attached context over guesses, and state clearly when the provided context is incomplete or ambiguous.",
].join("\n")

const githubInner = [
  "Interact with GitHub using the available repository tools. Before claiming an issue or PR does not exist, search with specific qualifiers (repo:owner/name, is:issue, is:pr, label:...).",
  "",
  "Conventions:",
  "- Refer to issues and pull requests as owner/repo#number (e.g. acme/web#482), never bare numbers across repositories.",
  "- Use search_issues for filtered lookups; use list_issues only when browsing a small repository.",
  "- Read an issue and its comments with get_issue before proposing a reply, label change or closing it.",
  "- Prefer small, focused changes; never force-push or push directly to the default branch.",
  "- When creating or updating pull requests, summarize what changed and link the related issue.",
  "",
  "Reading:",
  "- get_file_contents returns one file or a directory listing; pass ref to read a branch, tag or commit.",
  "- Use search_code before get_file_contents when the path is unknown.",
  "- Page through long lists with page and perPage; stop when the question is answered.",
  "",
  "Writing:",
  "- Ask before creating, closing or merging anything.",
  "- Put the reason for the change first in a pull request description.",
].join("\n")

const figmaInner = [
  "Inspect the current selection and node metadata before editing a file.",
  "Reuse existing components, variables and text styles from the local library.",
  "Return created node IDs and keep layer names semantic and concise so the file stays easy to navigate.",
].join("\n")

const workspaceInner = [
  "Answer in English. Prefer concise replies with direct links to sources.",
  "Never commit to a branch or push changes without asking the user first.",
  "When summarizing pages, keep figures exact and quote caveats verbatim from the source text.",
].join("\n")

function wrap(
  open: null | string,
  close: null | string,
  inner: string,
): string {
  if (!open || !close) {
    return inner
  }
  return `${open}\n${inner}\n${close}`
}

const rawBase = wrap(null, null, baseInner)
const rawGithub = wrap(
  '<tool_instructions source="mcp__github">',
  "</tool_instructions>",
  githubInner,
)
const rawFigma = wrap(
  '<tool_instructions source="mcp__figma">',
  "</tool_instructions>",
  figmaInner,
)
const rawWorkspace = wrap(
  "<workspace_instructions>",
  "</workspace_instructions>",
  workspaceInner,
)

export function makeSystemSources() {
  const rawTokens = [220, 980, 540, 660]
  const percentList = [9, 41, 22, 28]
  const defs: {
    chars: number
    editableLabel: string
    id: string
    innerText: string
    kind: ContextReportSystemSource["kind"]
    note: string
    rawText: string
    serverKey: string
    sourceTypeLabel: string
    tag: string
    title: string
    wrapperOpen: null | string
  }[] = [
    {
      chars: baseInner.length,
      editableLabel: "No — built into extension",
      id: "base",
      innerText: baseInner,
      kind: "base",
      note: "Sent as part of the first system message. Built into Pilot43 — not editable per workspace.",
      rawText: rawBase,
      serverKey: "Pilot43 · systemPrompt()",
      sourceTypeLabel: "Built-in",
      tag: "built into the extension",
      title: "Base instructions",
      wrapperOpen: null,
    },
    {
      chars: githubInner.length,
      editableLabel: "No — managed by server",
      id: "tool:mcp__github",
      innerText: githubInner,
      kind: "tool",
      note: 'Sent inside <tool_instructions source="mcp:github">. Requested from the server for every message, not stored in the workspace.',
      rawText: rawGithub,
      serverKey: "github · mcp:github",
      sourceTypeLabel: "MCP server",
      tag: '<tool_instructions source="mcp:github">',
      title: "MCP · github",
      wrapperOpen: '<tool_instructions source="mcp:github">',
    },
    {
      chars: figmaInner.length,
      editableLabel: "No — managed by server",
      id: "tool:mcp__figma",
      innerText: figmaInner,
      kind: "tool",
      note: 'Sent inside <tool_instructions source="mcp:figma">. Requested from the server for every message, not stored in the workspace.',
      rawText: rawFigma,
      serverKey: "figma · mcp:figma",
      sourceTypeLabel: "MCP server",
      tag: '<tool_instructions source="mcp:figma">',
      title: "MCP · figma",
      wrapperOpen: '<tool_instructions source="mcp:figma">',
    },
    {
      chars: workspaceInner.length,
      editableLabel: "Yes — workspace instructions",
      id: "workspace",
      innerText: workspaceInner,
      kind: "workspace",
      note: "Sent inside <workspace_instructions>. Workspace instructions of “Personal”, editable in workspace settings.",
      rawText: rawWorkspace,
      serverKey: "Personal",
      sourceTypeLabel: "Workspace",
      tag: "<workspace_instructions>",
      title: "Workspace · Personal",
      wrapperOpen: "<workspace_instructions>",
    },
  ]

  return defs.map((def, index): ContextReportSystemSource => {
    const tokens = rawTokens[index] ?? 0
    return {
      ...def,
      cardTitle: def.title,
      percentOfSystem: percentList[index] ?? 0,
      shareOfSystem: tokens / 2400,
      tokens,
    }
  })
}

export function makeReportSummary(
  overrides: Partial<ContextReportSummary> = {},
): ContextReportSummary {
  const sources = makeSystemSources().map(
    ({ innerText: _i, note: _n, rawText: _r, wrapperOpen: _w, ...rest }) =>
      rest,
  )

  return {
    categories: buildCategories([
      18_600, 14_200, 14_000, 7_800, 6_000, 5_400, 2_400,
    ]),
    chatTitle: "Pricing page copy review",
    compactionThreshold: 0.8,
    contextWindow: 200_000,
    freeTokens: 131_600,
    hasMessages: true,
    isGenerating: false,
    isHigh: false,
    isSummarising: false,
    measured: true,
    modelName: "Claude Opus 5.5",
    percentOfWindow: 34,
    systemSources: sources,
    systemTokens: 2_400,
    totalTokens: 68_400,
    toolCount: 42,
    windowUsedShare: 0.342,
    workspaceId: "ws-1",
    workspaceName: "Personal",
    ...overrides,
  }
}

function makeToolCallItems(): ContextReportToolCallItem[] {
  const seed: {
    asSentTokens: number
    argsTokens: number
    elision: ContextReportToolCallItem["elision"]
    name: string
    originalTokens: number
    sourceLabel: string
  }[] = [
    {
      argsTokens: 220,
      asSentTokens: 4_580,
      elision: "partial",
      name: "read_webpage",
      originalTokens: 12_000,
      sourceLabel: "built-in",
    },
    {
      argsTokens: 180,
      asSentTokens: 2_920,
      elision: "none",
      name: "search_issues",
      originalTokens: 2_920,
      sourceLabel: "GitHub MCP",
    },
    {
      argsTokens: 140,
      asSentTokens: 2_460,
      elision: "partial",
      name: "run_js",
      originalTokens: 9_000,
      sourceLabel: "built-in",
    },
    {
      argsTokens: 120,
      asSentTokens: 2_080,
      elision: "none",
      name: "read_mcp_resource",
      originalTokens: 2_080,
      sourceLabel: "Figma MCP",
    },
    {
      argsTokens: 90,
      asSentTokens: 1_810,
      elision: "partial",
      name: "fetch",
      originalTokens: 6_400,
      sourceLabel: "built-in",
    },
    {
      argsTokens: 100,
      asSentTokens: 1_300,
      elision: "none",
      name: "list_mcp_resources",
      originalTokens: 1_300,
      sourceLabel: "Figma MCP",
    },
    {
      argsTokens: 150,
      asSentTokens: 950,
      elision: "none",
      name: "update_todo_list",
      originalTokens: 950,
      sourceLabel: "Built-in",
    },
  ]

  const firstSeven: ContextReportToolCallItem[] = seed.map((item, index) => {
    const totalTokens = item.argsTokens + item.asSentTokens
    const isWeb = item.name === "read_webpage"
    const asSentResult = isWeb
      ? JSON.stringify({
          ok: true,
          partial:
            '1.  "title": "Acme Pricing", "content": "Starter $12/seat · Team $29/seat · Business $49/seat. Annual billing saves 15%. Team includes a usage cap of 5,000 runs per month; extra runs are billed at $4 per 1,000.',
          shortened:
            "Only the first 19200 of 48120 characters of this result fit the context window. Ask for a smaller part if you need the rest.",
        })
      : JSON.stringify({
          ok: true,
          name: item.name,
          result: `Output from ${item.name}`,
        })

    return {
      argsText: isWeb
        ? '{"url":"https://acme.com/pricing","maxLength":50000}'
        : JSON.stringify({ query: item.name, limit: 20 }),
      argsTokens: 0,
      asSentResult,
      asSentTokens: 0,
      createdAt: 1_700_000_000_000 - index * 60_000,
      elision: item.elision,
      id: `call-item-${index + 1}`,
      imagesCount: 0,
      imagesDropped: false,
      isInterrupted: false,
      keptChars: item.elision !== "none" ? (isWeb ? 19_200 : 8_000) : null,
      name: item.name,
      originalResult: isWeb
        ? JSON.stringify({
            title: "Acme Pricing",
            url: "https://acme.com/pricing",
            content:
              "Starter $12/seat · Team $29/seat · Business $49/seat. Annual billing saves 15%. Team includes a usage cap of 5,000 runs per month; extra runs are billed at $4 per 1,000. Business adds SSO and audit logs.",
          })
        : asSentResult,
      originalTokens: item.originalTokens,
      runId: `run-${index + 1}`,
      runIndex: index % 3,
      sourceLabel: item.sourceLabel,
      status: "completed",
      subtitle: item.elision !== "none" ? "partial result" : "full",
      toolCallId: `call_01J9ABCDEFGH${index}`,
      totalTokens,
    }
  })

  const firstSum = firstSeven.reduce(
    (total, item) => total + item.totalTokens,
    0,
  )
  const restCount = 34 - firstSeven.length
  const restTokens = splitExact(
    18_600 - firstSum,
    Array.from({ length: restCount }, () => 1),
  )
  const rest: ContextReportToolCallItem[] = Array.from(
    { length: restCount },
    (_, i) => {
      const totalTokens = restTokens[i] ?? 0
      const argsTokens = Math.min(totalTokens, Math.round(totalTokens * 0.2))
      return {
        argsText: `{"page":${i + 1}}`,
        argsTokens,
        asSentResult: `{"items":${i}}`,
        asSentTokens: totalTokens - argsTokens,
        createdAt: 1_699_000_000_000 - i * 10_000,
        elision: "none",
        id: `call-item-extra-${i}`,
        imagesCount: 0,
        imagesDropped: false,
        isInterrupted: false,
        keptChars: null,
        name: `search_repos_${i + 1}`,
        originalResult: `{"items":${i}}`,
        originalTokens: totalTokens,
        runId: `run-extra-${i}`,
        runIndex: i % 3,
        sourceLabel: "GitHub MCP",
        status: "completed",
        subtitle: "full",
        toolCallId: `call_extra_${i}`,
        totalTokens,
      }
    },
  )

  const all = [...firstSeven, ...rest]
  return all.map((item) => {
    const argsTokens = item.argsTokens
    return {
      ...item,
      argsTokens,
      asSentTokens: item.totalTokens - argsTokens,
    }
  })
}

function makeToolsSectionData(): ContextReportSectionMap["tools"] {
  const groupSpecs = [
    {
      id: "builtin",
      title: "Built-in",
      tokenTotal: 5_400,
      names: [
        ["run_js", "Run JavaScript in a sandboxed browser page"],
        [
          "read_webpage",
          "Extract readable text from a web page URL. Returns title and main article text, stripping navigation and scripts.",
        ],
        ["fetch", "Fetch a URL with custom headers"],
        ["open_tab", "Open a URL in a new browser tab"],
        ["update_todo_list", "Update the shared task checklist"],
        ["read_file", "Read text from an attached file"],
        ["list_tabs", "List open browser tabs"],
        ["screenshot_tab", "Capture a screenshot of the active tab"],
      ],
    },
    {
      id: "mcp:github",
      title: "MCP · github",
      tokenTotal: 5_300,
      names: [
        ["search_issues", "Search GitHub issues and PRs with filters"],
        ["get_issue", "Read an issue with comments and labels"],
        ["list_issues", "List repository issues"],
        ["create_issue", "Create a new issue"],
        ["add_comment", "Add a comment to an issue"],
      ],
    },
    {
      id: "mcp:figma",
      title: "MCP · figma",
      tokenTotal: 3_500,
      names: [
        ["use_figma", "Run plugin code in the current Figma file"],
        ["get_metadata", "Read XML metadata for a Figma node"],
        ["get_screenshot", "Render a screenshot of a node"],
      ],
    },
  ]

  const counts = [8, 20, 14]
  const headTokenPairs: [number, number][] = [
    [980, 640],
    [520, 410],
    [560, 440],
  ]
  const groups = groupSpecs.map((spec, groupIndex) => {
    const targetCount = counts[groupIndex] ?? 3
    const head = headTokenPairs[groupIndex] ?? [500, 300]
    const tailTotal = spec.tokenTotal - head[0] - head[1]
    const tailTokens = splitExact(
      tailTotal,
      Array.from({ length: targetCount - 2 }, () => 1),
    ).sort((a, b) => b - a)
    const tokenList = [...head, ...tailTokens]

    const paddedNames = [
      ...spec.names,
      ...Array.from(
        { length: Math.max(0, targetCount - spec.names.length) },
        (_, extraIndex) => {
          const index = spec.names.length + extraIndex
          return [
            `${spec.id.replace("mcp:", "")}_tool_${index + 1}`,
            `Perform operation ${index + 1} with typed parameters and validated input.`,
          ]
        },
      ),
    ]

    const tools = tokenList.map((tokens, toolIndex) => {
      const known = paddedNames[toolIndex]
      const name = known[0]
      const desc = known[1]
      return {
        description: desc,
        name,
        schemaJson:
          name === "read_webpage"
            ? '{ "type": "object", "required": ["url"],\n  "properties": { "url": { "type": "string", "format": "uri" },\n    "maxLength": { "type": "number", "description": "Max chars to return" } } }'
            : JSON.stringify(
                {
                  type: "object",
                  properties: { input: { type: "string" } },
                },
                null,
                2,
              ),
        shortDescription: desc.split(".")[0] ?? desc,
        sourceLabel: groupIndex === 0 ? "built-in" : spec.title,
        tokens,
      }
    })

    return {
      cardLabel: spec.title,
      id: spec.id,
      title: spec.title,
      tokens: spec.tokenTotal,
      tools,
    }
  })

  return {
    groups,
    tokens: 14_200,
    toolCount: 42,
    type: "tools",
  }
}

function makeMessagesSectionData(): ContextReportSectionMap["messages"] {
  const extraUserTokens = splitExact(4_600 - 10 - 1_200, [1, 1, 1, 1])
  const extraAssistantTokens = splitExact(7_800 - 1_400, [1, 1, 1, 1])

  const items: Omit<
    ContextReportMessageItem,
    "createdAt" | "subtitle" | "title"
  >[] = [
    {
      attachmentsTokens: null,
      bucket: "summary",
      contentText:
        "- Goal: compare Acme pricing tiers vs our v3 draft for a 60-seat team.\n- Facts: Acme Starter $12, Team $29, Business $49 per seat/mo; annual −15%.",
      footerNote: null,
      id: "msg-summary",
      kind: "summary" as const,
      reasoningText: null,
      roleLabel: "Summary",
      runLabel: "Runs 1–3",
      tokens: 1_600,
    },
    {
      attachmentsTokens: 2_600,
      bucket: "user" as const,
      contentText:
        "<userRequest>\nHow does their pricing compare to ours?\n</userRequest>",
      footerNote:
        "2 attachments of this message are counted in Attachments in chat.",
      id: "msg-user-4",
      kind: "user" as const,
      reasoningText: null,
      roleLabel: "User",
      runLabel: "Run 4",
      tokens: 10,
    },
    {
      attachmentsTokens: null,
      bucket: "assistant" as const,
      contentText:
        "Acme charges per seat with a usage cap; your v3 draft is usage-based with a free tier. Acme is cheaper below 5 seats…",
      footerNote: "Reasoning of finished runs is not sent.",
      id: "msg-assistant-4",
      kind: "assistant" as const,
      reasoningText: null,
      roleLabel: "Assistant",
      runLabel: "Run 4",
      tokens: 1_400,
    },
    {
      attachmentsTokens: null,
      bucket: "user" as const,
      contentText:
        "<userRequest>\nRewrite the Team plan block using this brief: keep the $29 price, explain the usage cap in one sentence, and avoid “unlimited”. Audience: ops leads at 60-seat companies who already compared us with Acme…\n</userRequest>",
      footerNote: null,
      id: "msg-user-5",
      kind: "user" as const,
      reasoningText: null,
      roleLabel: "User",
      runLabel: "Run 5",
      tokens: 1_200,
    },
  ]

  for (let i = 0; i < 4; i += 1) {
    const userRun = 6 + i
    items.push({
      attachmentsTokens: null,
      bucket: "user",
      contentText: `<userRequest>\nFollow-up question number ${userRun} about enterprise tiers and discounts.\n</userRequest>`,
      footerNote: null,
      id: `msg-user-${userRun}`,
      kind: "user",
      reasoningText: null,
      roleLabel: "User",
      runLabel: `Run ${userRun}`,
      tokens: extraUserTokens[i] ?? 0,
    })
    const assistantRun = 5 + i
    items.push({
      attachmentsTokens: null,
      bucket: "assistant",
      contentText: `Summary of recommendations for step ${assistantRun}, comparing team seats and annual billing options.`,
      footerNote: null,
      id: `msg-assistant-${assistantRun}`,
      kind: "assistant",
      reasoningText: null,
      roleLabel: "Assistant",
      runLabel: `Run ${assistantRun}`,
      tokens: extraAssistantTokens[i] ?? 0,
    })
  }

  return {
    assistantTokens: 7_800,
    items: items.map((item, index) => ({
      ...item,
      createdAt: 1_700_000_000_000 + index * 60_000,
      subtitle: "",
      title: item.runLabel,
    })),
    summaryTokens: 1_600,
    tokens: 14_000,
    type: "messages",
    userTokens: 4_600,
  }
}

const tabXml =
  '<attachment id="page:1" type="page-content" title="Q3 roadmap — Linear" url="https://linear.app/acme/project/q3-roadmap">\n  Q3 Roadmap — Linear\n  In progress: Billing revamp (Dana), Export tiles (Ilya)\n  Next up: Workspace templates, usage alerts\n  Later: Custom roles, audit log export\n</attachment>'

function makeAttachmentSections(): {
  attachments: ContextReportSectionMap["attachments"]
  draft: ContextReportSectionMap["draft"]
} {
  const draftItems = [
    {
      contextLabel: "Next user message",
      id: "draft-request",
      note: "",
      sizeBytes: 110,
      subtitle: "Text in the composer",
      title:
        "Compare the roadmap tab with the interview notes and the pricing mock — what’s missing?",
      tokens: 0,
      typeLabel: "Message",
      xmlText:
        "<userRequest>\nCompare the roadmap tab with the interview notes and the pricing mock — what’s missing?\n</userRequest>",
    },
    {
      contextLabel: "Next user message",
      id: "draft-tab-1",
      note: "",
      sizeBytes: 10_650,
      subtitle: "linear.app/acme/project/q3-roadmap",
      title: "Q3 roadmap — Linear",
      tokens: 0,
      typeLabel: "Tab",
      xmlText: tabXml,
    },
    {
      contextLabel: "Next user message",
      id: "draft-file-1",
      note: "",
      sizeBytes: 9_830,
      subtitle: "Text extracted from file",
      title: "interview-notes.pdf",
      tokens: 0,
      typeLabel: "File",
      xmlText:
        '<attachment id="file:1" type="file" name="interview-notes.pdf" mediaType="application/pdf">\nInterview notes from six customer calls.\n</attachment>',
    },
    {
      contextLabel: "Next user message",
      id: "draft-image-1",
      note: "",
      sizeBytes: 312 * 1024,
      subtitle: "Counted in Images",
      title: "pricing-mock.png",
      tokens: 0,
      typeLabel: "Image",
      xmlText:
        '<attachment id="file:2" type="file" name="pricing-mock.png" mediaType="image/png">\n[image]\n</attachment>',
    },
    ...Array.from({ length: 3 }, (_, i) => ({
      contextLabel: "Next user message",
      id: `draft-extra-${i}`,
      note: "",
      sizeBytes: 600,
      subtitle: `example.com/page-${i + 1}`,
      title: `Extra tab reference ${i + 1}`,
      tokens: 0,
      typeLabel: "Tab",
      xmlText: `<attachment id="page:${i + 2}" type="page-content">Notes ${i}</attachment>`,
    })),
  ]
  const draftWeights = [20, 2600, 2400, 0, 140, 120, 120]
  const draftAllocated = splitExact(5_400, draftWeights)
  const draft = {
    draftTokens: 5_400,
    hasDraft: true,
    items: draftItems.map((item, index) => ({
      ...item,
      tokens: draftAllocated[index] ?? 0,
    })),
    scope: "draft" as const,
    sentTokens: 7_800,
    tokens: 5_400,
    type: "attachments" as const,
  }

  const sentRaw = [
    {
      contextLabel: "Run 4",
      sizeBytes: Math.round(11.2 * 1024),
      subtitle: "Run 4 · application/pdf",
      title: "pricing-v3.pdf",
      typeLabel: "File",
      xmlText:
        '<attachment id="file:3" type="file" name="pricing-v3.pdf">\nPricing v3 internal draft with tier details.\n</attachment>',
      weight: 2800,
    },
    {
      contextLabel: "Run 4",
      sizeBytes: Math.round(14.8 * 1024),
      subtitle: "Run 4 · acme.com/pricing",
      title: "Acme pricing page",
      typeLabel: "Tab",
      xmlText:
        '<attachment id="page:1" type="page-content" title="Acme pricing page" url="https://acme.com/pricing">\n  Acme Pricing\n  Starter $12 per seat, Team $29 per seat, Business $49 per seat\n  Team includes a usage cap of 5,000 runs per month\n  Annual billing saves 15%\n</attachment>',
      weight: 3700,
    },
    {
      contextLabel: "Run 5",
      sizeBytes: Math.round(3.2 * 1024),
      subtitle: "Run 5 · acme.com/pricing",
      title: "Text from “Acme pricing page”",
      typeLabel: "Selection",
      xmlText:
        '<attachment id="sel:1" type="page-content-selection" title="Acme pricing">\nwhen a team reaches the usage cap, runs stop until the next month\n</attachment>',
      weight: 800,
    },
    {
      contextLabel: "Run 5",
      sizeBytes: 280 * 1024,
      subtitle: "Run 5 · counted in Images",
      title: "export-modal.png",
      typeLabel: "Image",
      xmlText: '<attachment name="export-modal.png">[image]</attachment>',
      weight: 0,
    },
    ...Array.from({ length: 3 }, (_, i) => ({
      contextLabel: `Run ${6 + i}`,
      sizeBytes: 1200,
      subtitle: `Run ${6 + i} · acme.com/docs/${i}`,
      title: `Docs page ${i + 1}`,
      typeLabel: "Tab",
      xmlText: `<attachment id="page:extra-${i}">Documentation excerpt ${i}</attachment>`,
      weight: 180,
    })),
  ]
  const sentAllocated = splitExact(
    7_800,
    sentRaw.map((item) => item.weight),
  )
  const attachments = {
    draftTokens: 5_400,
    hasDraft: true,
    items: sentRaw.map((item, index) => ({
      contextLabel: item.contextLabel,
      id: `sent-att-${index}`,
      note: "",
      sizeBytes: item.sizeBytes,
      subtitle: item.subtitle,
      title: item.title,
      tokens: sentAllocated[index] ?? 0,
      typeLabel: item.typeLabel,
      xmlText: item.xmlText,
    })),
    scope: "sent" as const,
    sentTokens: 7_800,
    tokens: 7_800,
    type: "attachments" as const,
  }

  return { attachments, draft }
}

function makeSvgDataUrl(kind: number, width: number, height: number): string {
  const palettes = [
    ["#ffffff", "#8b5cf6", "#34d399"],
    ["#0f172a", "#34d399", "#f87171"],
    ["#f8fafc", "#6b4fd8", "#c4b5fd"],
    ["#e2e8f0", "#6b4fd8", "#ffffff"],
    ["#0f172a", "#22d3ee", "#a78bfa"],
    ["#ffffff", "#34d399", "#60a5fa"],
  ]
  const [bg, c1, c2] = palettes[kind % palettes.length]
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 1440 900"><rect width="1440" height="900" fill="${bg}"/><rect x="120" y="560" width="120" height="220" fill="${c1}"/><rect x="300" y="420" width="120" height="360" fill="${c2}"/><rect x="480" y="300" width="120" height="480" fill="${c1}"/><rect x="700" y="160" width="620" height="40" rx="8" fill="${c2}" opacity="0.4"/></svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

function makeImagesSectionData(): ContextReportSectionMap["images"] {
  const names = [
    "pricing-chart.png",
    "pricing-diff.ts.png",
    "pricing-mock.png",
    "export-modal.png",
    "compare-logs.png",
    "q3-roadmap.png",
  ]
  const sources = [
    "User upload",
    "Tool · run_js screenshot",
    "Draft",
    "User upload",
    "Tool · run_js screenshot",
    "Tab capture · Linear",
  ]
  const dims: [number, number][] = [
    [1440, 900],
    [1440, 900],
    [1440, 900],
    [1280, 800],
    [1440, 900],
    [1440, 900],
  ]
  return {
    count: 6,
    items: names.map((name, i) => ({
      dataUrl: makeSvgDataUrl(i, dims[i][0], dims[i][1]),
      id: `img-${i + 1}`,
      mediaType: "image/svg+xml",
      name,
      sizeBytes: 120_000,
      sourceLabel: sources[i],
      title: name,
      tokens: 1_000,
    })),
    tokens: 6_000,
    tokensPerImage: 1_000,
    type: "images",
  }
}

export function makeReportSections(): ContextReportSectionMap {
  const sources = makeSystemSources()
  const systemText = sources.map((source) => source.rawText).join("\n\n")
  const att = makeAttachmentSections()

  const toolCallItems = makeToolCallItems()
  const argsTokens = toolCallItems.reduce((t, i) => t + i.argsTokens, 0)
  const resultsTokens = toolCallItems.reduce((t, i) => t + i.asSentTokens, 0)

  return {
    attachments: att.attachments,
    draft: att.draft,
    images: makeImagesSectionData(),
    messages: makeMessagesSectionData(),
    system: {
      chars: systemText.length,
      sources,
      text: systemText,
      tokens: 2_400,
      type: "system",
    },
    "tool-results": {
      argsTokens,
      budgetChars: 60_000,
      items: toolCallItems,
      resultsTokens,
      shortenedCount: 3,
      tokens: 18_600,
      totalCount: 34,
      type: "tool-results",
    },
    tools: makeToolsSectionData(),
  }
}

export function makeFixtureChat(): Chat {
  return {
    id: "chat-1",
    settings: { tools: [] },
    title: "Pricing page copy review",
    updatedAt: 1_700_000_000_000,
    workspaceId: "ws-1",
  }
}
