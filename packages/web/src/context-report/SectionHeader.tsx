import type { ReactNode } from "react"

import { CheckIcon, CopyIcon, DownloadIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { Badge } from "../app/components/Badge"
import { Button } from "../app/components/Button"
import { toast } from "../app/components/ToastProvider"
import { downloadTextFile } from "./download"
import s from "./report.module.css"

export function SectionHeader({
  copyText,
  description,
  downloadName,
  downloadText,
  extraActions,
  overline,
  statusLabel,
  switchControl,
  title,
  titleExtra,
  tokensLabel,
}: {
  copyText?: string
  description?: string
  downloadName?: string
  downloadText?: string
  extraActions?: ReactNode
  overline: string
  statusLabel?: string
  switchControl?: ReactNode
  title: string
  titleExtra?: ReactNode
  tokensLabel?: string
}) {
  const [isCopied, setIsCopied] = useState(false)
  const timerRef = useRef<null | ReturnType<typeof setTimeout>>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current)
      }
    }
  }, [])

  const handleCopy = () => {
    if (copyText === undefined) {
      return
    }
    if (!navigator.clipboard) {
      toast("Clipboard is unavailable", "error")
      return
    }

    void navigator.clipboard.writeText(copyText).then(
      () => {
        setIsCopied(true)
        if (timerRef.current !== null) {
          clearTimeout(timerRef.current)
        }
        timerRef.current = setTimeout(() => {
          timerRef.current = null
          setIsCopied(false)
        }, 1500)
      },
      () => toast("Could not copy to clipboard", "error"),
    )
  }

  const handleDownload = () => {
    const text = downloadText ?? copyText
    if (!downloadName || text === undefined) {
      return
    }
    downloadTextFile(downloadName, text)
  }

  return (
    <div className={s.sectionHeader} data-testid="section-header">
      <p className={s.sectionOverline}>{overline}</p>

      <div className={s.sectionTitleRow}>
        <h2 className={s.sectionTitle}>{title}</h2>
        {titleExtra}
        {tokensLabel ? <Badge tone="accent">{tokensLabel}</Badge> : null}
        {statusLabel ? <Badge tone="warning">{statusLabel}</Badge> : null}

        <div className={s.sectionActions}>
          {extraActions}
          {switchControl}
          {copyText !== undefined ? (
            <Button
              icon={isCopied ? <CheckIcon /> : <CopyIcon />}
              size="small"
              variant="secondary"
              onClick={handleCopy}
            >
              {isCopied ? "Copied" : "Copy"}
            </Button>
          ) : null}
          {downloadName && (downloadText ?? copyText) !== undefined ? (
            <Button
              icon={<DownloadIcon />}
              size="small"
              variant="secondary"
              onClick={handleDownload}
            >
              Download .txt
            </Button>
          ) : null}
        </div>
      </div>

      {description ? (
        <p className={s.sectionDescription}>{description}</p>
      ) : null}
    </div>
  )
}
