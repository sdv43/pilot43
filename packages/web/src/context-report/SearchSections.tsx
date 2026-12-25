import type { ReactNode } from "react"

import { SearchIcon } from "lucide-react"

import { cn } from "../shared/cn"
import s from "./report.module.css"
import { ReportState } from "./ReportState"
import { SectionHeader } from "./SectionHeader"
import {
  buildHighlightParts,
  type ReportSearchResult,
  type SearchMatch,
} from "./utils"

export function SearchResultsSection({
  isLoading,
  onOpenMatch,
  result,
}: {
  isLoading: boolean
  onOpenMatch: (match: SearchMatch) => void
  result: ReportSearchResult
}) {
  return (
    <div className={s.sectionStack} data-testid="search-results">
      <SectionHeader
        description={
          isLoading
            ? "Searching the snapshot…"
            : `Found in ${result.groupCount} ${result.groupCount === 1 ? "part" : "parts"} of the next request.`
        }
        overline="SEARCH"
        title={`“${result.query}”`}
        tokensLabel={`${result.totalMatches} ${result.totalMatches === 1 ? "match" : "matches"}`}
      />

      {result.groups.map((group) => (
        <section
          key={group.partId}
          className={s.searchGroup}
          data-testid={`search-group-${group.partId}`}
        >
          <div className={s.searchGroupHeader}>
            <span
              aria-hidden="true"
              className={s.navDot}
              style={{ backgroundColor: group.color }}
            />
            <span className={s.searchGroupTitle}>{group.label}</span>
            <div className={s.sectionSpacer} />
            <span className={s.searchGroupCount}>
              {`${group.matches.length} ${group.matches.length === 1 ? "match" : "matches"}`}
            </span>
          </div>

          {group.matches.map((match) => (
            <button
              key={match.key}
              className={s.searchMatch}
              type="button"
              onClick={() => onOpenMatch(match)}
            >
              <span className={s.searchMatchTitle}>{match.title}</span>
              <span className={s.searchMatchSnippet}>
                {buildHighlightParts(match.snippet, result.query).map((part) =>
                  part.hit ? (
                    <mark key={part.start} className={s.searchHit}>
                      {part.text}
                    </mark>
                  ) : (
                    <span key={part.start}>{part.text}</span>
                  ),
                )}
              </span>
            </button>
          ))}
        </section>
      ))}
    </div>
  )
}

export function SearchEmptyState({
  onClear,
  query,
}: {
  onClear: () => void
  query: string
}) {
  return (
    <div className={s.stateFillFull}>
      <ReportState
        actions={[{ label: "Clear search", onClick: onClear }]}
        description="Search covers the text of every part in this snapshot. Check the spelling or try fewer words."
        icon={<SearchIcon />}
        stateKey="search-empty"
        title={`Nothing found for “${query}”`}
      />
    </div>
  )
}

export function ReportFullState({
  actions,
  description,
  icon,
  stateKey,
  title,
}: {
  actions: { label: string; onClick: () => void }[]
  description: string
  icon: ReactNode
  stateKey: "chat-not-found" | "snapshot-failed"
  title: string
}) {
  return (
    <div className={cn(s.stateFillFull)} data-testid={`state-${stateKey}`}>
      <ReportState
        actions={actions}
        description={description}
        icon={icon}
        stateKey={stateKey}
        title={title}
      />
    </div>
  )
}
