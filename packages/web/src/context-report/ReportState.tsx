import type { ReactNode } from "react"

import { Button } from "../app/components/Button"
import s from "./report.module.css"

const EMPTY_ACTIONS: { label: string; onClick: () => void }[] = []

export function ReportState({
  actions = EMPTY_ACTIONS,
  description,
  icon,
  stateKey,
  title,
}: {
  actions?: { label: string; onClick: () => void }[]
  description: string
  icon: ReactNode
  stateKey?: string
  title: string
}) {
  return (
    <div
      className={s.reportState}
      data-state={stateKey}
      data-testid="report-state"
      role="status"
    >
      <div aria-hidden="true" className={s.reportStateIcon}>
        {icon}
      </div>
      <h2 className={s.reportStateTitle}>{title}</h2>
      <p className={s.reportStateDescription}>{description}</p>
      {actions.length > 0 ? (
        <div className={s.reportStateActions}>
          {actions.slice(0, 2).map((action) => (
            <Button
              key={action.label}
              size="small"
              variant="secondary"
              onClick={action.onClick}
            >
              {action.label}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
