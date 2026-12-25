import { RefreshCwIcon, SearchIcon, XIcon } from "lucide-react"

import { Button } from "../app/components/Button"
import { cn } from "../shared/cn"
import s from "./report.module.css"
import { formatSnapshotTime, formatWindowLabel } from "./utils"

export function HeaderBar({
  chatTitle,
  contextWindow,
  isChatNotFound,
  isInitialLoading,
  isRefreshing,
  isSnapshotFailed,
  modelName,
  onRefresh,
  onSearchChange,
  search,
  snapshotUpdatedAt,
}: {
  chatTitle: string
  contextWindow: null | number | undefined
  isChatNotFound: boolean
  isInitialLoading: boolean
  isRefreshing: boolean
  isSnapshotFailed: boolean
  modelName: string
  onRefresh: () => void
  onSearchChange: (value: string) => void
  search: string
  snapshotUpdatedAt: number | undefined
}) {
  const subtitle = isChatNotFound
    ? "Chat unavailable"
    : `${chatTitle} · ${modelName || "Unknown model"} · ${formatWindowLabel(contextWindow)}`
  const showControls = !isChatNotFound && !isSnapshotFailed

  return (
    <header className={s.topBar} data-testid="context-report-header">
      <div className={s.topBarLeft}>
        <h1 className={s.reportTitle}>Context report</h1>
        <div className={s.reportSubtitle} title={subtitle}>
          {subtitle}
        </div>
      </div>

      {showControls ? (
        <div className={s.topBarActions}>
          <span className={s.snapshotTime}>
            {isInitialLoading
              ? "Building snapshot…"
              : snapshotUpdatedAt
                ? `Snapshot from ${formatSnapshotTime(snapshotUpdatedAt)}`
                : ""}
          </span>

          <Button
            disabled={isInitialLoading || isRefreshing}
            icon={<RefreshCwIcon className={cn(isRefreshing && s.spinIcon)} />}
            size="small"
            variant="secondary"
            onClick={onRefresh}
          >
            Refresh
          </Button>

          <div
            className={s.searchBox}
            data-disabled={isInitialLoading || undefined}
          >
            <SearchIcon aria-hidden="true" className={s.searchIcon} />
            <input
              aria-label="Search in report"
              className={s.searchInput}
              disabled={isInitialLoading}
              placeholder="Search in report"
              type="text"
              value={search}
              onChange={(event) => onSearchChange(event.currentTarget.value)}
            />
            {search.length > 0 && !isInitialLoading ? (
              <button
                aria-label="Clear search"
                className={s.clearSearchButton}
                title="Clear search"
                type="button"
                onClick={() => onSearchChange("")}
              >
                <XIcon aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </header>
  )
}
