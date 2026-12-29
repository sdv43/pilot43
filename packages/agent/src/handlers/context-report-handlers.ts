import type {
  Chat,
  ContextReportAttachmentItem,
  ContextReportAttachmentsSection,
  ContextReportCategoryId,
  ContextReportCategorySummary,
  ContextReportImageItem,
  ContextReportImagesSection,
  ContextReportMessageItem,
  ContextReportMessagesSection,
  ContextReportQuery,
  ContextReportSectionData,
  ContextReportSectionKey,
  ContextReportSectionMap,
  ContextReportSummary,
  ContextReportSystemSection,
  ContextReportSystemSource,
  ContextReportSystemSourceSummary,
  ContextReportToolCallItem,
  ContextReportToolGroup,
  ContextReportToolItem,
  ContextReportToolResultsSection,
  ContextReportToolsSection,
  FileAttachment,
  MessageAssistant,
  MessageRun,
  MessageUser,
  Prompt,
} from "@pilot43/protocol"

import {
  builtinPrompts,
  contextReportCategories,
  contextReportChatNotFoundMessage,
  defaultHistorySummaryThreshold,
  getBase64ByteLength,
  getFileAttachmentDataUrl,
  getKnownContextWindow,
  getToolResultImages,
  serializeUserMessageContent,
  serializeUserMessageParts,
} from "@pilot43/protocol"

import type { AgentContext } from "../context"
import type { ChatAssistantMessage } from "../models"
import type { Tool } from "../tools/types"
import type { SystemPromptPart } from "./message-run-handlers/utils/prepare-run"

import { estimateChatTokens } from "./chat-handlers"
import {
  estimateToolSchemaTokens,
  resolveSystemAndTools,
} from "./context-report-tool-cache"
import {
  allocateIntegerPercents,
  allocatePercentTenths,
  allocateTokens,
  byteLength,
  formatCompactTokens,
} from "./context-report-utils"
import {
  buildConversationHistoryDetailed,
  historyToolResultBudget,
} from "./message-run-handlers/utils/chat-history"
import { toolResultsWindowShare } from "./message-run-handlers/utils/conversation"
import {
  charsPerToken,
  estimateTextTokens,
  getValidHistorySummary,
  imageTokens,
} from "./message-run-handlers/utils/history-summary"
import { getToolSource } from "./message-run-handlers/utils/user-prompts"
import { resolveModelContextWindow } from "./model-provider-handlers"

type Attachment = MessageUser["attachments"][number]

interface ToolCallDescriptor {
  argsText: string
  asSentResult: string
  createdAt: number
  elision: ContextReportToolCallItem["elision"]
  id: string
  imagesCount: number
  imagesDropped: boolean
  isInterrupted: boolean
  keptChars: null | number
  name: string
  originalResult: string
  originalTokens: number
  rawArgsWeight: number
  rawTotalWeight: number
  runId: string
  runIndex: number
  sourceLabel: string
  status: null | string
  subtitle: string
  toolCallId: string
}

interface MessageDescriptor {
  attachmentsTokens: null | number
  bucket: ContextReportMessageItem["bucket"]
  contentText: string
  createdAt: number
  footerNote: null | string
  id: string
  kind: ContextReportMessageItem["kind"]
  rawWeight: number
  reasoningText: null | string
  roleLabel: string
  runLabel: string
  subtitle: string
  title: string
}

interface AttachmentDescriptor {
  contextLabel: string
  id: string
  rawWeight: number
  sizeBytes: number
  subtitle: string
  title: string
  typeLabel: string
  xmlText: string
}

interface ImageDescriptor {
  attachment: FileAttachment
  id: string
  sourceLabel: string
}

interface SystemSourceDescriptor {
  cardTitle: string
  chars: number
  editableLabel: string
  id: string
  innerText: string
  kind: ContextReportSystemSourceSummary["kind"]
  note: string
  rawText: string
  rawWeight: number
  serverKey: string
  sourceTypeLabel: string
  tag: string
  title: string
  wrapperOpen: null | string
}

interface ToolGroupDescriptor {
  cardLabel: string
  id: string
  rawWeight: number
  title: string
  tools: {
    description: string
    name: string
    rawWeight: number
    schemaJson: string
    shortDescription: string
    sourceLabel: string
  }[]
}

interface ContextReportModel {
  attachmentDescriptorsByScope: Record<"draft" | "sent", AttachmentDescriptor[]>
  hasDraft: boolean
  imageDescriptors: ImageDescriptor[]
  messageDescriptors: MessageDescriptor[]
  summary: ContextReportSummary
  systemDescriptors: SystemSourceDescriptor[]
  toolCallDescriptors: ToolCallDescriptor[]
  toolGroupDescriptors: ToolGroupDescriptor[]
  toolResultBudgetChars: number
}

export async function handleChatContextBreakdownGet(
  ctx: AgentContext,
  query: ContextReportQuery,
): Promise<ContextReportSummary> {
  const model = await buildContextReportModel(ctx, query)

  return model.summary
}

export async function handleChatContextSectionGet<
  S extends ContextReportSectionKey,
>(
  ctx: AgentContext,
  query: ContextReportQuery,
  section: S,
): Promise<ContextReportSectionMap[S]> {
  const model = await buildContextReportModel(ctx, query)
  const categoryTokens = (id: ContextReportCategoryId) =>
    model.summary.categories.find((category) => category.id === id)?.tokens ?? 0

  let result: ContextReportSectionData
  const sectionKey: ContextReportSectionKey = section

  switch (sectionKey) {
    case "system": {
      const sources = allocateSourceTokens(
        model.systemDescriptors,
        categoryTokens("system"),
      )
      const text = sources.map((source) => source.rawText).join("")

      result = {
        chars: text.length,
        sources,
        text,
        tokens: categoryTokens("system"),
        type: "system",
      } satisfies ContextReportSystemSection
      break
    }

    case "tool-results": {
      result = buildToolResultsSection(
        model.toolCallDescriptors,
        categoryTokens("tool-results"),
        model.toolResultBudgetChars,
      )
      break
    }

    case "tools": {
      result = buildToolsSection(
        model.toolGroupDescriptors,
        categoryTokens("tools"),
      )
      break
    }

    case "messages": {
      result = buildMessagesSection(
        model.messageDescriptors,
        categoryTokens("messages"),
      )
      break
    }

    case "draft":
    case "attachments": {
      const scope: "draft" | "sent" = sectionKey === "draft" ? "draft" : "sent"
      const tokens =
        scope === "draft"
          ? categoryTokens("draft")
          : categoryTokens("attachments")
      const descriptors = model.attachmentDescriptorsByScope[scope]
      const itemTokensList = allocateTokens(
        descriptors.map((descriptor) => descriptor.rawWeight),
        tokens,
      )
      const items: ContextReportAttachmentItem[] = descriptors.map(
        (descriptor, index) => {
          const itemTokens = itemTokensList[index] ?? 0

          return {
            contextLabel: descriptor.contextLabel,
            id: descriptor.id,
            note:
              descriptor.typeLabel === "Image"
                ? "Image tokens are counted in Images"
                : tokens
                  ? `~${formatCompactTokens(itemTokens)} of ${formatCompactTokens(tokens)} tokens in this section`
                  : "No tokens in this section",
            sizeBytes: descriptor.sizeBytes,
            subtitle: descriptor.subtitle,
            title: descriptor.title,
            tokens: itemTokens,
            typeLabel: descriptor.typeLabel,
            xmlText: descriptor.xmlText,
          }
        },
      )

      result = {
        draftTokens: categoryTokens("draft"),
        hasDraft: model.hasDraft,
        items,
        scope,
        sentTokens: categoryTokens("attachments"),
        tokens,
        type: "attachments",
      } satisfies ContextReportAttachmentsSection
      break
    }

    case "images": {
      const tokens = categoryTokens("images")
      const itemTokensList = allocateTokens(
        model.imageDescriptors.map(() => imageTokens),
        tokens,
      )

      result = {
        count: model.imageDescriptors.length,
        items: model.imageDescriptors.map(
          (descriptor, index): ContextReportImageItem => ({
            dataUrl: getFileAttachmentDataUrl(descriptor.attachment),
            id: descriptor.id,
            mediaType: descriptor.attachment.mediaType,
            name: descriptor.attachment.name,
            sizeBytes:
              descriptor.attachment.size ||
              getBase64ByteLength(descriptor.attachment.content),
            sourceLabel: descriptor.sourceLabel,
            title: descriptor.attachment.name,
            tokens: itemTokensList[index] ?? 0,
          }),
        ),
        tokens,
        tokensPerImage: imageTokens,
        type: "images",
      } satisfies ContextReportImagesSection
      break
    }
  }

  return result as ContextReportSectionMap[S]
}

async function buildContextReportModel(
  ctx: AgentContext,
  query: ContextReportQuery,
): Promise<ContextReportModel> {
  const chat = query.chatId
    ? await ctx.store.getChatById(query.chatId)
    : undefined
  if (query.chatId && !chat) {
    throw new Error(contextReportChatNotFoundMessage)
  }
  const workspaceId = chat?.workspaceId ?? query.workspaceId
  const workspace = workspaceId
    ? await ctx.store.getWorkspaceById(workspaceId)
    : undefined
  const [messageRuns, settings, provider, allPrompts] = await Promise.all([
    chat ? ctx.store.getMessageRunsByChat(chat.id) : Promise.resolve([]),
    ctx.store.getAppSettings(),
    query.model.providerId
      ? ctx.store.getModelProviderById(query.model.providerId)
      : Promise.resolve(undefined),
    ctx.store.getAllPrompts(),
  ])

  const contextWindow =
    query.model.contextWindow ??
    (provider
      ? resolveModelContextWindow(provider, {
          id: query.model.name,
          name: query.model.name,
        })
      : getKnownContextWindow(query.model.name))

  const effectiveChat: Chat = chat ?? {
    id: query.chatId ?? "context-preview",
    settings: {
      tools: Object.entries(query.toolsState ?? {}).map(([name, enabled]) => ({
        enabled,
        name,
      })),
    },
    title: "",
    workspaceId: workspaceId ?? "",
  }

  const {
    systemPrompt,
    systemPromptParts,
    systemAndToolsTokens,
    systemRawWeight,
    tools,
    toolsRawWeight,
  } = await resolveSystemAndTools(ctx, effectiveChat, workspace)
  const prompts: Prompt[] = [...builtinPrompts, ...allPrompts]
  const toolResultBudgetChars = Math.min(
    historyToolResultBudget,
    contextWindow
      ? Math.floor(contextWindow * toolResultsWindowShare * charsPerToken)
      : Infinity,
  )
  const isGenerating = chat?.isGenerating ?? false
  const syntheticRunId = "context-report-next-run"
  const nextRunCreatedAt = (messageRuns.at(-1)?.createdAt ?? 0) + 1
  const syntheticRun: MessageRun = {
    assistantMessages: [],
    chatId: effectiveChat.id,
    createdAt: nextRunCreatedAt,
    error: null,
    id: syntheticRunId,
    modelMeta: {
      name: query.model.name,
      provider: query.model.providerId,
      settings: {},
    },
    status: "pending",
    updatedAt: nextRunCreatedAt,
    userMessage: {
      attachments: [],
      content: "",
      createdAt: nextRunCreatedAt,
      id: "context-report-next-user",
      messageRunId: syntheticRunId,
      role: "user",
    },
  }
  const runsForHistory = isGenerating
    ? messageRuns
    : [...messageRuns, syntheticRun]
  const history = buildConversationHistoryDetailed(
    systemPrompt,
    runsForHistory,
    chat,
    prompts,
    contextWindow
      ? {
          maxToolResultCharacters: Math.floor(
            contextWindow * toolResultsWindowShare * charsPerToken,
          ),
        }
      : {},
  )

  const toolByName = new Map<string, Tool>(
    tools.map((tool) => [tool.definition.name, tool]),
  )

  const toolGroupDescriptors = buildToolGroupDescriptors(tools)

  const toolCallDescriptors: ToolCallDescriptor[] = []
  let toolResultsRawWeight = 0
  const messageDescriptors: MessageDescriptor[] = []
  const sentAttachmentDescriptors: AttachmentDescriptor[] = []
  const imageDescriptors: ImageDescriptor[] = []

  const userMessageEntries = history.entries.filter(
    (entry) =>
      entry.kind === "user" &&
      entry.userMessage &&
      entry.runId !== syntheticRunId,
  )
  const lastUserEntry = userMessageEntries.at(-1)
  const lastRunIndex = runsForHistory.length - 1
  const validSummary = getValidHistorySummary(chat, messageRuns)
  const coveredRunCount = validSummary
    ? Math.max(
        0,
        Math.min(
          messageRuns.findIndex((run) => run.id === validSummary.throughRunId) +
            1,
          isGenerating ? messageRuns.length - 1 : messageRuns.length,
        ),
      )
    : 0
  const summaryRunLabel =
    coveredRunCount > 1 ? `Runs 1–${coveredRunCount}` : "Run 1"

  for (const entry of history.entries) {
    if (entry.kind === "system") {
      continue
    }

    const runNumber = (entry.runIndex ?? 0) + 1
    const runLabel = `Run ${runNumber}`
    const createdAt = entry.createdAt ?? 0

    if (entry.summaryPrefix) {
      const rawWeight = estimateTextTokens(entry.summaryPrefix)
      messageDescriptors.push({
        attachmentsTokens: null,
        bucket: "summary",
        contentText: entry.summaryPrefix,
        createdAt,
        footerNote: null,
        id: `${entry.messageId ?? "msg"}-summary`,
        kind: "summary",
        rawWeight,
        reasoningText: null,
        roleLabel: "Summary",
        runLabel: summaryRunLabel,
        subtitle: "Sent inside the first user message",
        title: "chat.historySummary · prepended inside first user message",
      })
    }

    if (entry.contextPrefix) {
      const rawWeight = estimateTextTokens(entry.contextPrefix)
      messageDescriptors.push({
        attachmentsTokens: null,
        bucket: "user",
        contentText: entry.contextPrefix,
        createdAt,
        footerNote: "Added from chat.todoList to the last user message.",
        id: `${entry.messageId ?? "msg"}-context`,
        kind: "context",
        rawWeight,
        reasoningText: null,
        roleLabel: "User",
        runLabel,
        subtitle: "Environment and todo list prepended",
        title: `${runLabel} · environment & todo list prepended`,
      })
    }

    if (entry.runId === syntheticRunId) {
      continue
    }

    if (entry.kind === "user" && entry.userMessage) {
      const parts = serializeUserMessageParts(entry.userMessage, prompts)
      const nonImageParts = parts.attachmentParts.filter(
        (part) => !isImageAttachment(part.attachment),
      )
      const nonImageWeight = nonImageParts.reduce(
        (total, part) => total + estimateTextTokens(part.text),
        0,
      )

      parts.attachmentParts.forEach((part) => {
        sentAttachmentDescriptors.push(
          makeAttachmentDescriptor(
            part.attachment,
            part.text,
            `${entry.messageId ?? "user"}-${part.id}`,
            runLabel,
            { isDraft: false },
          ),
        )
      })

      const requestWeight = estimateTextTokens(parts.requestBlock)
      if (parts.requestBlock && requestWeight > 0) {
        const isLatestUser = entry === lastUserEntry
        const title =
          nonImageParts.length > 0
            ? `${runLabel} · user request with attachments`
            : isLatestUser
              ? `${runLabel} · latest user request · <userRequest>`
              : `${runLabel} · user request · <userRequest>`
        const notes: string[] = []
        if (nonImageParts.length > 0) {
          notes.push(
            `Attachments of this message (~${formatCompactTokens(nonImageWeight)}) are counted in Attachments in chat.`,
          )
        }
        const imagesCount =
          entry.message.role === "user"
            ? (entry.message.images?.length ?? 0)
            : 0
        if (imagesCount > 0) {
          notes.push(
            `${imagesCount} ${imagesCount === 1 ? "image" : "images"} of this message counted in Images.`,
          )
        }

        messageDescriptors.push({
          attachmentsTokens: nonImageParts.length > 0 ? nonImageWeight : null,
          bucket: "user",
          contentText: parts.requestBlock,
          createdAt,
          footerNote: notes.length > 0 ? notes.join(" ") : null,
          id: `${entry.messageId ?? "user"}-text`,
          kind: "user",
          rawWeight: requestWeight,
          reasoningText: null,
          roleLabel: "User",
          runLabel,
          subtitle: "User text (<userRequest>)",
          title,
        })
      }

      ;(entry.message.role === "user"
        ? (entry.message.images ?? [])
        : []
      ).forEach((image, imageIndex) => {
        imageDescriptors.push({
          attachment: image,
          id: `${entry.messageId ?? "user"}-image-${imageIndex}`,
          sourceLabel: "User upload",
        })
      })
    }

    if (entry.kind === "user_answer" && entry.message.role === "user") {
      const rawWeight = estimateTextTokens(entry.message.content)
      if (rawWeight > 0) {
        messageDescriptors.push({
          attachmentsTokens: null,
          bucket: "user",
          contentText: entry.message.content,
          createdAt,
          footerNote: "Answer to a follow-up question.",
          id: `${entry.messageId ?? "answer"}-answer`,
          kind: "user_answer",
          rawWeight,
          reasoningText: null,
          roleLabel: "User",
          runLabel,
          subtitle: "Answer to follow-up question",
          title: `${runLabel} · answer to follow-up question`,
        })
      }
    }

    if (entry.kind === "tool_images" && entry.message.role === "user") {
      const caption = entry.message.content
      const captionWeight = estimateTextTokens(caption)

      if (captionWeight > 0) {
        messageDescriptors.push({
          attachmentsTokens: null,
          bucket: "user",
          contentText: caption,
          createdAt,
          footerNote: "Images attached below this note are counted in Images.",
          id: `${entry.messageId ?? "tools"}-tool-images-${createdAt}`,
          kind: "tool-images",
          rawWeight: captionWeight,
          reasoningText: null,
          roleLabel: "User",
          runLabel,
          subtitle: "Tool images note",
          title: `${runLabel} · images returned by tool calls`,
        })
      }

      ;(entry.message.images ?? []).forEach((image, imageIndex) => {
        const source = entry.imageSources?.[imageIndex]
        imageDescriptors.push({
          attachment: image,
          id: `${entry.messageId ?? "img"}-tool-${imageIndex}`,
          sourceLabel: `Tool · ${source?.toolName ?? "tool"}`,
        })
      })
    }

    if (entry.kind === "assistant" && entry.message.role === "assistant") {
      pushAssistantMessageDescriptor(
        messageDescriptors,
        entry.message,
        entry.assistantMessage,
        (entry.reasoningSent ?? false) && provider?.type !== "openai",
        runLabel,
        (entry.runIndex ?? 0) === lastRunIndex,
        `${entry.messageId ?? "assistant"}-${createdAt}`,
        createdAt,
      )
    }

    if (entry.kind === "tool" && entry.toolEntry) {
      const toolEntry = entry.toolEntry
      const toolCall = entry.toolCall
      const argsString =
        toolCall?.arguments ?? JSON.stringify(toolEntry.args ?? {})
      const name = toolCall?.name ?? toolEntry.name
      const asSentResult =
        entry.message.role === "tool" ? entry.message.content : ""
      const originalResult = entry.originalResultContent ?? asSentResult
      const rawArgsWeight = estimateTextTokens(name + argsString)
      const rawResWeight = estimateTextTokens(asSentResult)
      const kept = entry.elidedKeptChars
      const elision: ContextReportToolCallItem["elision"] =
        kept === undefined ? "none" : kept > 0 ? "partial" : "elided"
      const imagesCount = getToolResultImages(toolEntry.result).length
      const sourceLabel = resolveToolSourceLabel(name, toolByName.get(name))
      const subtitle =
        elision === "partial"
          ? "partial result"
          : elision === "elided"
            ? "result removed"
            : `${sourceLabel} · full`

      toolResultsRawWeight += rawArgsWeight + rawResWeight
      toolCallDescriptors.push({
        argsText: argsString,
        asSentResult,
        createdAt,
        elision,
        id: `${toolCall?.id ?? toolEntry.id ?? entry.messageId ?? "call"}-${toolCallDescriptors.length}`,
        imagesCount,
        imagesDropped: kept === 0 && imagesCount > 0,
        isInterrupted: toolEntry.result === null,
        keptChars: kept ?? null,
        name,
        originalResult,
        originalTokens: estimateTextTokens(originalResult),
        rawArgsWeight,
        rawTotalWeight: rawArgsWeight + rawResWeight,
        runId: entry.runId ?? "",
        runIndex: entry.runIndex ?? 0,
        sourceLabel,
        status: toolEntry.status ?? null,
        subtitle,
        toolCallId: toolCall?.id ?? toolEntry.id ?? `${entry.messageId}-tool`,
      })
    }
  }

  const draft = query.draft
  const hasDraft = draft !== undefined
  const draftMessage: MessageUser | null = draft
    ? {
        attachments: draft.attachments,
        attachmentReferences: draft.attachmentReferences,
        commandReference: draft.commandReference,
        content: draft.content,
        createdAt: 0,
        id: "draft",
        messageRunId: "",
        role: "user",
      }
    : null
  const draftParts = draftMessage
    ? serializeUserMessageParts(draftMessage, prompts)
    : null
  const draftAttachmentDescriptors: AttachmentDescriptor[] = []
  let draftRawWeight = 0
  let draftImageCount = 0

  if (draftParts && draftMessage) {
    const innerRequest = draftParts.requestBlock
      .replace(/^<userRequest>\n/, "")
      .replace(/\n<\/userRequest>$/, "")
    if (innerRequest.trim().length > 0) {
      const weight = estimateTextTokens(draftParts.requestBlock)
      draftAttachmentDescriptors.push({
        contextLabel: "Next user message",
        id: "draft-request",
        rawWeight: weight,
        sizeBytes: byteLength(draftParts.requestBlock),
        subtitle: "Text in the composer",
        title: innerRequest.trim().replace(/\s+/g, " "),
        typeLabel: "Message",
        xmlText: draftParts.requestBlock,
      })
    }

    draftParts.attachmentParts.forEach((part, index) => {
      if (isImageAttachment(part.attachment)) {
        draftImageCount += 1
        imageDescriptors.push({
          attachment: part.attachment,
          id: `draft-image-${index}`,
          sourceLabel: "Draft upload",
        })
      }

      draftAttachmentDescriptors.push(
        makeAttachmentDescriptor(
          part.attachment,
          part.text,
          `draft-att-${index}-${part.id}`,
          "Next user message",
          { isDraft: true },
        ),
      )
    })
    draftRawWeight = draftAttachmentDescriptors.reduce(
      (total, descriptor) => total + descriptor.rawWeight,
      0,
    )
  }

  const imagesRawWeight = imageDescriptors.length * imageTokens
  const attachmentsRawWeight = sentAttachmentDescriptors.reduce(
    (total, descriptor) => total + descriptor.rawWeight,
    0,
  )
  const messagesRawWeight = messageDescriptors.reduce(
    (total, descriptor) => total + descriptor.rawWeight,
    0,
  )

  const rawCategoryWeights: Record<ContextReportCategoryId, number> = {
    attachments: attachmentsRawWeight,
    draft: draftRawWeight,
    images: imagesRawWeight,
    messages: messagesRawWeight,
    "tool-results": toolResultsRawWeight,
    tools: toolsRawWeight,
    system: systemRawWeight,
  }

  const chatEstimate = chat
    ? estimateChatTokens(messageRuns, validSummary, systemAndToolsTokens)
    : null
  const draftFooterTokens = computeDraftFooterTokens(draftMessage)
  const rawTotal = contextReportCategories.reduce(
    (total, category) => total + rawCategoryWeights[category.id],
    0,
  )
  const measured = chatEstimate !== null
  const totalTokens = measured
    ? (chatEstimate ?? 0) + draftFooterTokens + draftImageCount * imageTokens
    : rawTotal

  const sentImagesRawWeight =
    (imageDescriptors.length - draftImageCount) * imageTokens
  const categoryTokenList = allocateTokens(
    contextReportCategories.map((category) => {
      if (!measured) return rawCategoryWeights[category.id]
      if (category.id === "draft") return 0
      if (category.id === "images") return sentImagesRawWeight
      return rawCategoryWeights[category.id]
    }),
    measured ? (chatEstimate ?? 0) : totalTokens,
  )
  if (measured) {
    contextReportCategories.forEach((category, index) => {
      if (category.id === "draft") {
        categoryTokenList[index] =
          (categoryTokenList[index] ?? 0) + draftFooterTokens
      } else if (category.id === "images") {
        categoryTokenList[index] =
          (categoryTokenList[index] ?? 0) + draftImageCount * imageTokens
      }
    })
  }
  const categoryPercents = allocateIntegerPercents(categoryTokenList)

  const categories: ContextReportCategorySummary[] =
    contextReportCategories.map((category, index) => {
      const tokens = categoryTokenList[index] ?? 0
      const label =
        category.id === "images" && imageDescriptors.length > 0
          ? `Images (${imageDescriptors.length})`
          : category.label

      return {
        color: category.color,
        id: category.id,
        itemCount: categoryItemCount(
          category.id,
          systemPromptParts.length,
          toolGroupDescriptors,
          toolCallDescriptors,
          messageDescriptors,
          imageDescriptors.length,
          sentAttachmentDescriptors,
          draftAttachmentDescriptors,
        ),
        label,
        percent: categoryPercents[index] ?? 0,
        share: totalTokens > 0 ? tokens / totalTokens : 0,
        tokens,
      }
    })

  const systemCategoryTokens =
    categories.find((category) => category.id === "system")?.tokens ?? 0
  const systemDescriptors = buildSystemSourceDescriptors(
    systemPromptParts,
    workspace,
  )
  const systemSources = allocateSourceTokens(
    systemDescriptors,
    systemCategoryTokens,
  )

  const windowUsedShare = contextWindow ? totalTokens / contextWindow : null
  const percentOfWindow = contextWindow
    ? Math.round((totalTokens / contextWindow) * 100)
    : null
  const compactionThreshold =
    (settings.historySummaryThreshold ?? defaultHistorySummaryThreshold) / 100

  const summary: ContextReportSummary = {
    categories,
    chatTitle: chat?.title || "New chat",
    compactionThreshold,
    contextWindow: contextWindow ?? null,
    freeTokens: contextWindow ? Math.max(0, contextWindow - totalTokens) : null,
    hasMessages:
      messageDescriptors.length > 0 || toolCallDescriptors.length > 0,
    isGenerating: chat?.isGenerating ?? false,
    isHigh: contextWindow
      ? totalTokens >= contextWindow * compactionThreshold
      : false,
    isSummarising: chat?.isSummarisingHistory ?? false,
    measured,
    modelName: query.model.name,
    percentOfWindow,
    systemSources: systemSources.map(toSystemSourceSummary),
    systemTokens: systemCategoryTokens,
    totalTokens,
    toolCount: tools.length,
    windowUsedShare,
    workspaceId: workspaceId ?? null,
    workspaceName: workspace?.name ?? null,
  }

  return {
    attachmentDescriptorsByScope: {
      draft: draftAttachmentDescriptors,
      sent: sentAttachmentDescriptors,
    },
    hasDraft,
    imageDescriptors,
    messageDescriptors,
    summary,
    systemDescriptors,
    toolCallDescriptors,
    toolGroupDescriptors,
    toolResultBudgetChars,
  }
}

function isImageAttachment(
  attachment: Attachment,
): attachment is FileAttachment {
  return attachment.type === "file" && attachment.mediaType.startsWith("image/")
}

function computeDraftFooterTokens(draftMessage: MessageUser | null): number {
  if (!draftMessage) {
    return 0
  }
  if (
    draftMessage.content.trim().length === 0 &&
    draftMessage.attachments.length === 0
  ) {
    return 0
  }

  const serialized = serializeUserMessageContent(draftMessage)

  return serialized.length > 0 ? Math.ceil(serialized.length / 4) : 0
}

function resolveToolSourceLabel(name: string, tool: Tool | undefined): string {
  const source = tool ? getToolSource(tool) : undefined
  if (source?.type === "mcp") {
    return `${formatServerName(source.server)} MCP`
  }
  if (!tool && name.startsWith("mcp__")) {
    return `${formatServerName(name.split("__")[1] ?? "mcp")} MCP`
  }

  return "Built-in"
}

function formatServerName(server: string): string {
  if (server.toLowerCase() === "github") {
    return "GitHub"
  }

  return server.charAt(0).toUpperCase() + server.slice(1)
}

function stripUrl(url: string): string {
  return url.replace(/^https?:\/\//, "")
}

function makeAttachmentDescriptor(
  attachment: Attachment,
  xmlText: string,
  id: string,
  contextLabel: string,
  { isDraft }: { isDraft: boolean },
): AttachmentDescriptor {
  if (attachment.type === "file") {
    if (attachment.mediaType.startsWith("image/")) {
      return {
        contextLabel,
        id,
        rawWeight: 0,
        sizeBytes: attachment.size || getBase64ByteLength(attachment.content),
        subtitle: isDraft
          ? "Counted in Images"
          : `${contextLabel} · counted in Images`,
        title: attachment.name,
        typeLabel: "Image",
        xmlText,
      }
    }

    return {
      contextLabel,
      id,
      rawWeight: estimateTextTokens(xmlText),
      sizeBytes: attachment.size || byteLength(attachment.content),
      subtitle: isDraft
        ? "Text extracted from file"
        : `${contextLabel} · ${attachment.mediaType}`,
      title: attachment.name,
      typeLabel: "File",
      xmlText,
    }
  }

  const typeLabel = attachment.type === "page-content" ? "Tab" : "Selection"
  const title = attachment.title || stripUrl(attachment.url)
  const detail =
    attachment.type === "page-content"
      ? stripUrl(attachment.url)
      : isDraft
        ? `Selection from ${stripUrl(attachment.url)}`
        : stripUrl(attachment.url)
  const subtitle = isDraft ? detail : `${contextLabel} · ${detail}`
  const sizeBytes = byteLength(xmlText)

  return {
    contextLabel,
    id,
    rawWeight: estimateTextTokens(xmlText),
    sizeBytes,
    subtitle,
    title,
    typeLabel,
    xmlText,
  }
}

function pushAssistantMessageDescriptor(
  list: MessageDescriptor[],
  message: ChatAssistantMessage,
  source: MessageAssistant | undefined,
  reasoningSent: boolean,
  runLabel: string,
  isLastRun: boolean,
  id: string,
  createdAt: number,
): void {
  const reasoning = reasoningSent ? message.reasoning : undefined
  const parts: string[] = []
  if (reasoning?.text) {
    parts.push(reasoning.text)
  }
  if (reasoning?.details?.length) {
    parts.push(JSON.stringify(reasoning.details, null, 2))
  }
  const reasoningText = parts.length > 0 ? parts.join("\n\n") : null
  const rawWeight =
    estimateTextTokens(message.content) +
    (reasoningText ? estimateTextTokens(reasoningText) : 0)

  if (rawWeight <= 0) {
    return
  }

  const hasStoredReasoning = Boolean(
    source?.thoughts || source?.reasoningDetails?.length,
  )
  const notes: string[] = []
  if (hasStoredReasoning && !reasoningSent) {
    notes.push("Reasoning of finished runs is not sent.")
  }
  const toolCallsCount = message.toolCalls?.length ?? 0
  if (toolCallsCount > 0) {
    notes.push(
      `${toolCallsCount} ${toolCallsCount === 1 ? "tool call" : "tool calls"} and results counted in Tool calls & results.`,
    )
  }

  list.push({
    attachmentsTokens: null,
    bucket: "assistant",
    contentText: message.content,
    createdAt,
    footerNote: notes.length > 0 ? notes.join(" ") : null,
    id,
    kind: "assistant",
    rawWeight,
    reasoningText,
    roleLabel: "Assistant",
    runLabel,
    subtitle: reasoningText ? "Assistant text and reasoning" : "Assistant text",
    title: reasoningText
      ? `${runLabel} · ${isLastRun ? "current run" : "reply"} · thoughts included in payload`
      : `${runLabel} · assistant reply`,
  })
}

function categoryItemCount(
  id: ContextReportCategoryId,
  systemSourceCount: number,
  toolGroups: ToolGroupDescriptor[],
  toolCalls: ToolCallDescriptor[],
  messages: MessageDescriptor[],
  imageCount: number,
  sentAttachments: AttachmentDescriptor[],
  draftAttachments: AttachmentDescriptor[],
): number {
  switch (id) {
    case "system":
      return systemSourceCount
    case "tools":
      return toolGroups.reduce((total, group) => total + group.tools.length, 0)
    case "tool-results":
      return toolCalls.length
    case "messages":
      return messages.length
    case "images":
      return imageCount
    case "attachments":
      return sentAttachments.length
    case "draft":
      return draftAttachments.length
  }
}

function buildSystemSourceDescriptors(
  parts: SystemPromptPart[],
  workspace: undefined | { name: string },
): SystemSourceDescriptor[] {
  return parts.map((part) => {
    if (part.kind === "base") {
      return {
        cardTitle: "Base instructions",
        chars: part.innerText.length,
        editableLabel: "No — built into extension",
        id: part.id,
        innerText: part.innerText,
        kind: "base",
        note: "Sent as part of the first system message. Built into Pilot43 — not editable per workspace.",
        rawText: part.rawText,
        rawWeight: estimateTextTokens(part.rawText),
        serverKey: "Pilot43 · systemPrompt()",
        sourceTypeLabel: "Built-in",
        tag: "built into the extension",
        title: "Base instructions",
        wrapperOpen: null,
      }
    }

    if (part.kind === "workspace") {
      const title = workspace?.name
        ? `Workspace · ${workspace.name}`
        : "Workspace instructions"

      return {
        cardTitle: title,
        chars: part.innerText.length,
        editableLabel: "Yes — workspace instructions",
        id: part.id,
        innerText: part.innerText,
        kind: "workspace",
        note: `Sent inside ${part.wrapperOpen ?? "<workspace_instructions>"}. Workspace instructions of “${workspace?.name ?? "this workspace"}”, editable in workspace settings.`,
        rawText: part.rawText,
        rawWeight: estimateTextTokens(part.rawText),
        serverKey: workspace?.name ?? "workspace",
        sourceTypeLabel: "Workspace",
        tag: part.wrapperOpen ?? "<workspace_instructions>",
        title,
        wrapperOpen: part.wrapperOpen,
      }
    }

    if (part.kind === "skills") {
      const title = "Skills catalog"

      return {
        cardTitle: title,
        chars: part.innerText.length,
        editableLabel: "Managed per workspace in Settings → Skills",
        id: part.id,
        innerText: part.innerText,
        kind: "skills",
        note: `Sent inside ${part.wrapperOpen ?? "<available_skills>"}. Names and descriptions of skills enabled in this workspace. Full instructions are not here — the model loads them on demand with the load_skill tool, which then count under Tool calls & results.`,
        rawText: part.rawText,
        rawWeight: estimateTextTokens(part.rawText),
        serverKey: "Workspace skills",
        sourceTypeLabel: "Skills catalog",
        tag: part.wrapperOpen ?? "<available_skills>",
        title,
        wrapperOpen: part.wrapperOpen,
      }
    }

    const serverName = part.source?.startsWith("mcp__")
      ? part.source.slice("mcp__".length)
      : (part.source ?? "provider")
    const title = part.source?.startsWith("mcp__")
      ? `MCP · ${serverName}`
      : (part.source ?? part.id)

    return {
      cardTitle: title,
      chars: part.innerText.length,
      editableLabel: "No — managed by server",
      id: part.id,
      innerText: part.innerText,
      kind: "tool",
      note: `Sent inside ${part.wrapperOpen ?? "<tool_instructions>"}. Requested from the server for every message, not stored in the workspace.`,
      rawText: part.rawText,
      rawWeight: estimateTextTokens(part.rawText),
      serverKey: `${serverName} · ${part.source ?? ""}`,
      sourceTypeLabel: part.source?.startsWith("mcp__")
        ? "MCP server"
        : "Tool provider",
      tag: part.wrapperOpen ?? part.source ?? "",
      title,
      wrapperOpen: part.wrapperOpen,
    }
  })
}

function toSystemSourceSummary(
  source: ContextReportSystemSource,
): ContextReportSystemSourceSummary {
  return {
    cardTitle: source.cardTitle,
    chars: source.chars,
    id: source.id,
    kind: source.kind,
    percentOfSystem: source.percentOfSystem,
    shareOfSystem: source.shareOfSystem,
    tag: source.tag,
    tokens: source.tokens,
    title: source.title,
  }
}

function allocateSourceTokens(
  descriptors: SystemSourceDescriptor[],
  systemTokens: number,
): ContextReportSystemSource[] {
  const tokensList = allocateTokens(
    descriptors.map((descriptor) => descriptor.rawWeight),
    systemTokens,
  )
  const tenths = allocatePercentTenths(
    tokensList.some((tokens) => tokens > 0)
      ? tokensList
      : descriptors.map((descriptor) => descriptor.rawWeight),
  )

  return descriptors.map((descriptor, index) => {
    const tokens = tokensList[index] ?? 0
    const tenthsValue = tenths[index] ?? 0

    return {
      cardTitle: descriptor.cardTitle,
      chars: descriptor.chars,
      editableLabel: descriptor.editableLabel,
      id: descriptor.id,
      innerText: descriptor.innerText,
      kind: descriptor.kind,
      note: descriptor.note,
      percentOfSystem: tenthsValue / 10,
      rawText: descriptor.rawText,
      serverKey: descriptor.serverKey,
      shareOfSystem: systemTokens > 0 ? tokens / systemTokens : 0,
      sourceTypeLabel: descriptor.sourceTypeLabel,
      tag: descriptor.tag,
      title: descriptor.title,
      tokens,
      wrapperOpen: descriptor.wrapperOpen,
    }
  })
}

function buildToolResultsSection(
  descriptors: ToolCallDescriptor[],
  tokens: number,
  budgetChars: number,
): ContextReportToolResultsSection {
  const sorted = descriptors
    .map((descriptor, index) => ({ descriptor, index }))
    .sort(
      (left, right) =>
        right.descriptor.rawTotalWeight - left.descriptor.rawTotalWeight ||
        left.index - right.index,
    )
    .map(({ descriptor }) => descriptor)
  const totalTokensList = allocateTokens(
    sorted.map((descriptor) => descriptor.rawTotalWeight),
    tokens,
  )

  const items: ContextReportToolCallItem[] = sorted.map((descriptor, index) => {
    const totalTokens = totalTokensList[index] ?? 0
    const argsTokens =
      totalTokens > 0 && descriptor.rawTotalWeight > 0
        ? Math.min(
            totalTokens,
            Math.round(
              (totalTokens * descriptor.rawArgsWeight) /
                descriptor.rawTotalWeight,
            ),
          )
        : 0

    return {
      argsText: descriptor.argsText,
      argsTokens,
      asSentResult: descriptor.asSentResult,
      asSentTokens: totalTokens - argsTokens,
      createdAt: descriptor.createdAt,
      elision: descriptor.elision,
      id: descriptor.id,
      imagesCount: descriptor.imagesCount,
      imagesDropped: descriptor.imagesDropped,
      isInterrupted: descriptor.isInterrupted,
      keptChars: descriptor.keptChars,
      name: descriptor.name,
      originalResult: descriptor.originalResult,
      originalTokens: descriptor.originalTokens,
      runId: descriptor.runId,
      runIndex: descriptor.runIndex,
      sourceLabel: descriptor.sourceLabel,
      status: descriptor.status,
      subtitle: descriptor.subtitle,
      toolCallId: descriptor.toolCallId,
      totalTokens,
    }
  })

  return {
    argsTokens: items.reduce((total, item) => total + item.argsTokens, 0),
    budgetChars,
    items,
    resultsTokens: items.reduce((total, item) => total + item.asSentTokens, 0),
    shortenedCount: items.filter((item) => item.elision !== "none").length,
    tokens,
    totalCount: items.length,
    type: "tool-results",
  }
}

function buildToolGroupDescriptors(tools: Tool[]): ToolGroupDescriptor[] {
  const groups = new Map<string, ToolGroupDescriptor>()

  for (const tool of tools) {
    const source = getToolSource(tool)
    const id = source.type === "builtin" ? "builtin" : `mcp:${source.server}`
    let group = groups.get(id)

    if (!group) {
      const title =
        source.type === "builtin" ? "Built-in" : `MCP · ${source.server}`
      group = {
        cardLabel: title,
        id,
        rawWeight: 0,
        title,
        tools: [],
      }
      groups.set(id, group)
    }

    const toolItem = {
      description: tool.definition.description,
      name: tool.definition.name,
      rawWeight: estimateToolSchemaTokens(tool),
      schemaJson: JSON.stringify(tool.inputSchema, null, 2),
      shortDescription:
        tool.definition.shortDescription ?? tool.definition.description,
      sourceLabel:
        source.type === "builtin" ? "built-in" : `MCP · ${source.server}`,
    }

    group.tools.push(toolItem)
    group.rawWeight += toolItem.rawWeight
  }

  return [...groups.values()].sort((left, right) => {
    if (left.id === "builtin") return -1
    if (right.id === "builtin") return 1
    return (
      right.rawWeight - left.rawWeight || left.title.localeCompare(right.title)
    )
  })
}

function buildToolsSection(
  groups: ToolGroupDescriptor[],
  tokens: number,
): ContextReportToolsSection {
  const groupTokensList = allocateTokens(
    groups.map((group) => group.rawWeight),
    tokens,
  )
  const resultGroups: ContextReportToolGroup[] = groups.map(
    (group, groupIndex) => {
      const groupTokens = groupTokensList[groupIndex] ?? 0
      const sortedTools = [...group.tools].sort(
        (left, right) => right.rawWeight - left.rawWeight,
      )
      const toolTokensList = allocateTokens(
        sortedTools.map((tool) => tool.rawWeight),
        groupTokens,
      )
      const items: ContextReportToolItem[] = sortedTools.map(
        (tool, toolIndex) => ({
          description: tool.description,
          name: tool.name,
          schemaJson: tool.schemaJson,
          shortDescription: tool.shortDescription,
          sourceLabel: tool.sourceLabel,
          tokens: toolTokensList[toolIndex] ?? 0,
        }),
      )

      return {
        cardLabel: group.cardLabel,
        id: group.id,
        title: group.title,
        tokens: groupTokens,
        tools: items,
      }
    },
  )

  return {
    groups: resultGroups,
    tokens,
    toolCount: resultGroups.reduce(
      (total, group) => total + group.tools.length,
      0,
    ),
    type: "tools",
  }
}

function buildMessagesSection(
  descriptors: MessageDescriptor[],
  tokens: number,
): ContextReportMessagesSection {
  const buckets = ["summary", "user", "assistant"] as const
  const bucketTokensList = allocateTokens(
    buckets.map((bucket) =>
      descriptors
        .filter((descriptor) => descriptor.bucket === bucket)
        .reduce((total, descriptor) => total + descriptor.rawWeight, 0),
    ),
    tokens,
  )
  const bucketTokensById = {
    assistant: bucketTokensList[2] ?? 0,
    summary: bucketTokensList[0] ?? 0,
    user: bucketTokensList[1] ?? 0,
  }

  const tokensByDescriptor = new Map<MessageDescriptor, number>()
  for (const bucket of buckets) {
    const inBucket = descriptors.filter(
      (descriptor) => descriptor.bucket === bucket,
    )
    const allocated = allocateTokens(
      inBucket.map((descriptor) => descriptor.rawWeight),
      bucketTokensById[bucket],
    )
    inBucket.forEach((descriptor, index) => {
      tokensByDescriptor.set(descriptor, allocated[index] ?? 0)
    })
  }

  const items: ContextReportMessageItem[] = descriptors.map((descriptor) => ({
    attachmentsTokens: descriptor.attachmentsTokens,
    bucket: descriptor.bucket,
    contentText: descriptor.contentText,
    createdAt: descriptor.createdAt,
    footerNote: descriptor.footerNote,
    id: descriptor.id,
    kind: descriptor.kind,
    reasoningText: descriptor.reasoningText,
    roleLabel: descriptor.roleLabel,
    runLabel: descriptor.runLabel,
    subtitle: descriptor.subtitle,
    title: descriptor.title,
    tokens: tokensByDescriptor.get(descriptor) ?? 0,
  }))

  return {
    assistantTokens: bucketTokensById.assistant,
    items,
    summaryTokens: bucketTokensById.summary,
    tokens,
    type: "messages",
    userTokens: bucketTokensById.user,
  }
}
