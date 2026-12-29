import type {
  ContextReportModelRef,
  ContextReportNavId,
  ContextReportQuery,
} from "@pilot43/protocol"

import {
  formatContextReportSectionParam,
  parseContextReportSectionParam,
} from "@pilot43/protocol"
import { useQueryClient } from "@tanstack/react-query"
import { TriangleAlertIcon } from "lucide-react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { Loader } from "../app/components/Loader"
import { useChatGetByWorkspace } from "../queries/chat"
import {
  useChatContextBreakdownGet,
  useChatContextSectionGet,
} from "../queries/contextReport"
import { parseContextReportUrl } from "../shared/context-report"
import { useContextReportDraftSubscriber } from "../shared/context-report-bridge"
import { useDebouncedValue } from "../shared/useDebouncedValue"
import { AttachmentsSection } from "./AttachmentsSection"
import { HeaderBar } from "./HeaderBar"
import { ImagesSection } from "./ImagesSection"
import { MessagesSection } from "./MessagesSection"
import { NarrowSectionPicker } from "./NarrowSectionPicker"
import { OverviewSection } from "./OverviewSection"
import s from "./report.module.css"
import { ReportSidebar } from "./ReportSidebar"
import {
  ReportFullState,
  SearchEmptyState,
  SearchResultsSection,
} from "./SearchSections"
import { MainSkeleton, SidebarSkeleton } from "./SectionSkeleton"
import { SectionStatus } from "./SectionStatus"
import { SystemPromptSection, SystemSourceSection } from "./SystemSections"
import { ToolResultsSection } from "./ToolResultsSection"
import { ToolsSection } from "./ToolsSection"
import {
  getMcpSettingsUrl,
  isChatNotFoundError,
  type MessageFilter,
  searchContextReport,
  type SearchMatch,
  type SourceTextMode,
  type SystemPromptMode,
  type ToolResultView,
} from "./utils"

const emptyModel: ContextReportModelRef = { name: "", providerId: "" }

export function ContextReportRoot() {
  const queryClient = useQueryClient()
  const [initialUrl] = useState(() =>
    parseContextReportUrl(window.location.search),
  )
  const initialWorkspaceId = initialUrl.workspaceId

  const [navId, setNavId] = useState<ContextReportNavId>(initialUrl.navId)
  const [search, setSearch] = useState("")
  const debouncedSearch = useDebouncedValue(search, 150)
  const activeSearch = debouncedSearch.trim()
  const isSearching = activeSearch.length > 0

  const [systemMode, setSystemMode] = useState<SystemPromptMode>("raw")
  const [sourceTextMode, setSourceTextMode] = useState<SourceTextMode>("inner")
  const [toolResultView, setToolResultView] = useState<ToolResultView>("asSent")
  const [messageFilter, setMessageFilter] = useState<MessageFilter>("all")
  const [selectedToolCallId, setSelectedToolCallId] = useState<
    string | undefined
  >(undefined)
  const [selectedAttachmentId, setSelectedAttachmentId] = useState<
    string | undefined
  >(undefined)
  const [highlightedId, setHighlightedId] = useState<string | undefined>(
    undefined,
  )
  const mainRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search)
      setNavId(parseContextReportSectionParam(params.get("section")))
    }

    window.addEventListener("popstate", handlePopState)
    return () => window.removeEventListener("popstate", handlePopState)
  }, [])

  const snapshot = useContextReportDraftSubscriber({
    chatId: initialUrl.chatId,
    ...(initialUrl.panelId ? { panelId: initialUrl.panelId } : {}),
    ...(initialWorkspaceId ? { workspaceId: initialWorkspaceId } : {}),
  })
  const chatId = snapshot ? snapshot.chatId : initialUrl.chatId

  const urlModel = initialUrl.model
  const effectiveModel = useMemo<ContextReportModelRef>(() => {
    if (snapshot?.model?.name && snapshot.model.providerId) {
      return snapshot.model
    }
    if (urlModel.name && urlModel.providerId) {
      return urlModel
    }
    return emptyModel
  }, [snapshot?.model, urlModel])

  const debouncedDraft = useDebouncedValue(snapshot?.draft, 500)
  const snapshotToolsState = snapshot?.toolsState

  const reportQuery = useMemo<ContextReportQuery>(
    () => ({
      chatId,
      model: effectiveModel,
      ...(debouncedDraft ? { draft: debouncedDraft } : {}),
      ...(snapshotToolsState ? { toolsState: snapshotToolsState } : {}),
      ...(initialWorkspaceId ? { workspaceId: initialWorkspaceId } : {}),
    }),
    [
      chatId,
      debouncedDraft,
      effectiveModel,
      initialWorkspaceId,
      snapshotToolsState,
    ],
  )

  const summaryQuery = useChatContextBreakdownGet(reportQuery, {
    enabled: true,
  })
  const summary = summaryQuery.data
  const chatNotFound =
    summaryQuery.isError && isChatNotFoundError(summaryQuery.error)
  const isInitialLoading = !summary && !summaryQuery.isError
  const isSnapshotFailed = !summary && summaryQuery.isError && !chatNotFound

  const workspaceChatsQuery = useChatGetByWorkspace(initialWorkspaceId)
  const foundChat = useMemo(
    () => workspaceChatsQuery.data?.find((chat) => chat.id === chatId),
    [chatId, workspaceChatsQuery.data],
  )
  const knownChatTitle = summary?.chatTitle || foundChat?.title || "New chat"
  const knownModelName = summary?.modelName || effectiveModel.name
  const knownContextWindow = summary
    ? summary.contextWindow
    : (effectiveModel.contextWindow ?? null)

  const sectionsEnabled = Boolean(summary) && !chatNotFound
  const isSystemNav = navId === "system" || navId.startsWith("source:")
  const isAttachmentsNav = navId === "draft" || navId === "attachments"
  const isDraftNav = navId === "draft"

  const systemQuery = useChatContextSectionGet(reportQuery, "system", {
    enabled: sectionsEnabled && (isSystemNav || isSearching),
  })
  const toolResultsQuery = useChatContextSectionGet(
    reportQuery,
    "tool-results",
    { enabled: sectionsEnabled && (navId === "tool-results" || isSearching) },
  )
  const toolsQuery = useChatContextSectionGet(reportQuery, "tools", {
    enabled: sectionsEnabled && (navId === "tools" || isSearching),
  })
  const messagesQuery = useChatContextSectionGet(reportQuery, "messages", {
    enabled: sectionsEnabled && (navId === "messages" || isSearching),
  })
  const draftQuery = useChatContextSectionGet(reportQuery, "draft", {
    enabled: sectionsEnabled && (isAttachmentsNav || isSearching),
  })
  const sentAttachmentsQuery = useChatContextSectionGet(
    reportQuery,
    "attachments",
    { enabled: sectionsEnabled && (isAttachmentsNav || isSearching) },
  )
  const imagesQuery = useChatContextSectionGet(reportQuery, "images", {
    enabled: sectionsEnabled && (navId === "images" || isSearching),
  })

  const systemData =
    systemQuery.data?.type === "system" ? systemQuery.data : undefined
  const toolResultsData =
    toolResultsQuery.data?.type === "tool-results"
      ? toolResultsQuery.data
      : undefined
  const toolsData =
    toolsQuery.data?.type === "tools" ? toolsQuery.data : undefined
  const messagesData =
    messagesQuery.data?.type === "messages" ? messagesQuery.data : undefined
  const draftData =
    draftQuery.data?.type === "attachments" ? draftQuery.data : undefined
  const sentAttachmentsData =
    sentAttachmentsQuery.data?.type === "attachments"
      ? sentAttachmentsQuery.data
      : undefined
  const imagesData =
    imagesQuery.data?.type === "images" ? imagesQuery.data : undefined

  const isSearchInitialLoading = Boolean(
    isSearching &&
    sectionsEnabled &&
    (systemQuery.isLoading ||
      toolResultsQuery.isLoading ||
      toolsQuery.isLoading ||
      messagesQuery.isLoading ||
      draftQuery.isLoading ||
      sentAttachmentsQuery.isLoading ||
      imagesQuery.isLoading),
  )

  const searchResult = useMemo(
    () =>
      searchContextReport(activeSearch, {
        draft: draftData,
        images: imagesData,
        messages: messagesData,
        sentAttachments: sentAttachmentsData,
        system: systemData,
        toolResults: toolResultsData,
        tools: toolsData,
      }),
    [
      activeSearch,
      draftData,
      imagesData,
      messagesData,
      sentAttachmentsData,
      systemData,
      toolResultsData,
      toolsData,
    ],
  )

  useEffect(() => {
    if (chatNotFound) {
      document.title = "Context report"
    } else {
      document.title = `Context report — ${knownChatTitle}`
    }
  }, [chatNotFound, knownChatTitle])

  useEffect(() => {
    if (!highlightedId || isSearching) {
      return
    }

    const rootElement = mainRef.current
    if (!rootElement) {
      return
    }

    const escaped =
      typeof CSS !== "undefined" && CSS.escape
        ? CSS.escape(highlightedId)
        : highlightedId
    const target = rootElement.querySelector(
      `[data-report-item-id="${escaped}"]`,
    )
    target?.scrollIntoView({ block: "center" })
  }, [
    highlightedId,
    isSearching,
    messagesData,
    sentAttachmentsData,
    systemData,
    toolResultsData,
    toolsData,
    draftData,
    imagesData,
    navId,
  ])

  const selectNav = useCallback((next: ContextReportNavId) => {
    setNavId(next)
    setSearch("")
    setHighlightedId(undefined)

    const url = new URL(window.location.href)
    url.searchParams.set("section", formatContextReportSectionParam(next))
    window.history.pushState(null, "", url.toString())
  }, [])

  const openSearchMatch = (match: SearchMatch) => {
    if (match.targetNavId.startsWith("source:") && match.sourceMode) {
      setSourceTextMode(match.sourceMode)
    }
    if (match.targetNavId === "tool-results" && match.itemId) {
      setSelectedToolCallId(match.itemId)
      setToolResultView("asSent")
    }
    if (
      (match.targetNavId === "attachments" || match.targetNavId === "draft") &&
      match.itemId
    ) {
      setSelectedAttachmentId(match.itemId)
    }
    if (match.targetNavId === "messages") {
      setMessageFilter("all")
    }

    selectNav(match.targetNavId)
    setHighlightedId(match.itemId)
  }

  const handleRefresh = () => {
    void summaryQuery.refetch()
    void queryClient.invalidateQueries({
      queryKey: ["chatContextSectionGet"],
      refetchType: "active",
    })
    if (initialWorkspaceId) {
      void queryClient.invalidateQueries({
        queryKey: ["chatGetByWorkspace", initialWorkspaceId],
      })
    }
  }

  const sourceId = navId.startsWith("source:")
    ? navId.slice("source:".length)
    : ""

  const slug =
    knownChatTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, "-")
      .replace(/^-+|-+$/g, "") || "context"

  const downloadNameFor = (part: string) =>
    `${slug}-${part.replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "")}.txt`

  const activeAttachmentsData = isDraftNav ? draftData : sentAttachmentsData
  const activeAttachmentsQuery = isDraftNav ? draftQuery : sentAttachmentsQuery

  const renderMainContent = () => {
    if (isSearching) {
      if (isSearchInitialLoading) {
        return (
          <div className={s.stateFill} role="status">
            <div className={s.loadingCenter}>
              <Loader height={20} width={20} />
              <span>Searching snapshot…</span>
            </div>
          </div>
        )
      }

      if (searchResult.totalMatches === 0) {
        return (
          <SearchEmptyState
            query={activeSearch}
            onClear={() => setSearch("")}
          />
        )
      }

      return (
        <SearchResultsSection
          isLoading={false}
          result={searchResult}
          onOpenMatch={openSearchMatch}
        />
      )
    }

    if (navId === "overview") {
      return summary ? (
        <OverviewSection
          downloadName={downloadNameFor("context-overview")}
          summary={summary}
          onSelectNav={selectNav}
        />
      ) : (
        <div className={s.sectionStack}>
          <SectionStatus
            isError={summaryQuery.isError}
            isLoading={summaryQuery.isLoading}
            onRetry={() => void summaryQuery.refetch()}
          />
        </div>
      )
    }

    if (navId === "system") {
      return (
        <SystemPromptSection
          data={systemData}
          downloadName={downloadNameFor("system-prompt")}
          isError={systemQuery.isError}
          isLoading={systemQuery.isLoading}
          mode={systemMode}
          onModeChange={setSystemMode}
          onRetry={() => void systemQuery.refetch()}
          onSelectSource={(id) => selectNav(`source:${id}`)}
        />
      )
    }

    if (navId.startsWith("source:")) {
      return (
        <SystemSourceSection
          data={systemData}
          downloadName={downloadNameFor(`system-source-${sourceId}`)}
          isError={systemQuery.isError}
          isLoading={systemQuery.isLoading}
          mode={sourceTextMode}
          sourceId={sourceId}
          workspaceId={summary?.workspaceId ?? initialWorkspaceId ?? null}
          onModeChange={setSourceTextMode}
          onRetry={() => void systemQuery.refetch()}
          onSelectNavSystem={() => selectNav("system")}
        />
      )
    }

    if (navId === "tool-results") {
      return (
        <ToolResultsSection
          data={toolResultsData}
          downloadName={downloadNameFor("tool-calls-results")}
          highlightedId={highlightedId}
          isError={toolResultsQuery.isError}
          isLoading={toolResultsQuery.isLoading}
          selectedId={selectedToolCallId}
          view={toolResultView}
          onRetry={() => void toolResultsQuery.refetch()}
          onSelect={(id) => {
            setSelectedToolCallId(id)
            setHighlightedId(undefined)
          }}
          onViewChange={setToolResultView}
        />
      )
    }

    if (navId === "tools") {
      return (
        <ToolsSection
          data={toolsData}
          downloadName={downloadNameFor("tools-schemas")}
          highlightedId={highlightedId}
          isError={toolsQuery.isError}
          isLoading={toolsQuery.isLoading}
          onRetry={() => void toolsQuery.refetch()}
        />
      )
    }

    if (navId === "messages") {
      return (
        <MessagesSection
          data={messagesData}
          downloadName={downloadNameFor("messages-summary")}
          filter={messageFilter}
          highlightedId={highlightedId}
          isError={messagesQuery.isError}
          isLoading={messagesQuery.isLoading}
          onFilterChange={setMessageFilter}
          onRetry={() => void messagesQuery.refetch()}
        />
      )
    }

    if (isAttachmentsNav) {
      return (
        <AttachmentsSection
          data={activeAttachmentsData}
          downloadName={downloadNameFor(
            isDraftNav ? "draft-attachments" : "chat-attachments",
          )}
          highlightedId={highlightedId}
          isError={activeAttachmentsQuery.isError}
          isLoading={activeAttachmentsQuery.isLoading}
          scope={isDraftNav ? "draft" : "sent"}
          selectedId={selectedAttachmentId}
          onRetry={() => void activeAttachmentsQuery.refetch()}
          onSelect={(id) => {
            setSelectedAttachmentId(id)
            setHighlightedId(undefined)
          }}
        />
      )
    }

    return (
      <ImagesSection
        data={imagesData}
        downloadName={downloadNameFor("images")}
        highlightedId={highlightedId}
        isError={imagesQuery.isError}
        isLoading={imagesQuery.isLoading}
        onRetry={() => void imagesQuery.refetch()}
      />
    )
  }

  const openWindowSettings = effectiveModel.providerId
    ? () =>
        window.open(
          new URL(
            `sidepanel.html#/settings/providers/${encodeURIComponent(effectiveModel.providerId)}`,
            window.location.href,
          ).toString(),
          "_blank",
          "noopener",
        )
    : undefined

  const fullWidthState = chatNotFound || isSnapshotFailed

  return (
    <div className={s.page} data-testid="context-report-page">
      <HeaderBar
        chatTitle={knownChatTitle}
        contextWindow={knownContextWindow}
        isChatNotFound={chatNotFound}
        isInitialLoading={isInitialLoading}
        isRefreshing={summaryQuery.isFetching && Boolean(summary)}
        isSnapshotFailed={isSnapshotFailed}
        modelName={knownModelName}
        search={search}
        snapshotUpdatedAt={
          summaryQuery.dataUpdatedAt ? summaryQuery.dataUpdatedAt : undefined
        }
        onRefresh={handleRefresh}
        onSearchChange={setSearch}
      />

      <div className={s.shell}>
        {fullWidthState ? (
          <main className={s.main}>
            {chatNotFound ? (
              <ReportFullState
                actions={[
                  { label: "Close tab", onClick: () => window.close() },
                ]}
                description="It was deleted, so there is nothing to report. Open the report again from another chat in the side panel."
                icon={<TriangleAlertIcon />}
                stateKey="chat-not-found"
                title="This chat no longer exists"
              />
            ) : (
              <ReportFullState
                actions={[
                  {
                    label: "Try again",
                    onClick: () => void summaryQuery.refetch(),
                  },
                  {
                    label: "Open MCP settings",
                    onClick: () =>
                      window.open(
                        getMcpSettingsUrl(window.location.href),
                        "_blank",
                        "noopener",
                      ),
                  },
                ]}
                description={buildSnapshotFailureDescription(
                  summaryQuery.error,
                )}
                icon={<TriangleAlertIcon />}
                stateKey="snapshot-failed"
                title="Couldn’t build the report"
              />
            )}
          </main>
        ) : (
          <>
            {summary ? (
              <ReportSidebar
                navId={navId}
                summary={summary}
                onOpenWindowSettings={openWindowSettings}
                onSelectNav={selectNav}
              />
            ) : (
              <SidebarSkeleton />
            )}

            <div className={s.contentColumn}>
              {summary ? (
                <NarrowSectionPicker
                  navId={navId}
                  summary={summary}
                  onSelectNav={selectNav}
                />
              ) : null}

              <main ref={mainRef} className={s.main}>
                {isInitialLoading ? <MainSkeleton /> : renderMainContent()}
              </main>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function buildSnapshotFailureDescription(error: unknown): string {
  const base =
    "Something went wrong while collecting the parts of the request. Try again. If it keeps failing, check your MCP servers."

  if (error instanceof Error && error.message) {
    const firstLine = error.message
      .replace(/^Error:\s*/i, "")
      .split("\n")[0]
      ?.trim()
      .slice(0, 120)
    if (firstLine && firstLine.length > 3 && firstLine !== base) {
      return `${base} Reason: ${firstLine}`
    }
  }

  return base
}
