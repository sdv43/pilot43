import type {
  ContextReportImageItem,
  ContextReportImagesSection,
} from "@pilot43/protocol"

import { ImageIcon } from "lucide-react"
import { useState } from "react"

import { cn } from "../shared/cn"
import { formatCompactTokens } from "../shared/context-usage"
import s from "./report.module.css"
import { ReportState } from "./ReportState"
import { SectionHeader } from "./SectionHeader"
import { SectionStatus } from "./SectionStatus"
import { buildImagesReportText } from "./utils"

export function ImagesSection({
  data,
  downloadName,
  highlightedId,
  isError,
  isLoading,
  onRetry,
}: {
  data: ContextReportImagesSection | undefined
  downloadName: string
  highlightedId?: string
  isError: boolean
  isLoading: boolean
  onRetry: () => void
}) {
  if (!data) {
    return (
      <div className={s.sectionStack} data-testid="images-section">
        <SectionHeader overline="IMAGE INPUTS" title="Images" />
        <SectionStatus
          isError={isError}
          isLoading={isLoading}
          onRetry={onRetry}
        />
      </div>
    )
  }

  return (
    <div className={s.sectionStack} data-testid="images-section">
      <SectionHeader
        copyText={buildImagesReportText(data)}
        description={`${data.count} ${data.count === 1 ? "image" : "images"}, about ${formatCompactTokens(data.tokensPerImage)} tokens each. This is a local estimate: the provider may count by resolution.`}
        downloadName={downloadName}
        overline="IMAGE INPUTS"
        title="Images"
        tokensLabel={`~${formatCompactTokens(data.tokens)} tokens`}
      />

      {data.items.length === 0 ? (
        <div className={s.stateFill}>
          <ReportState
            description="Image uploads, tab captures and screenshots from tool calls are shown here after they are added to the context."
            icon={<ImageIcon />}
            title="No images"
          />
        </div>
      ) : (
        <div className={s.imageGrid}>
          {data.items.map((image) => (
            <ImageCard
              key={image.id}
              highlighted={highlightedId === image.id}
              image={image}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function ImageCard({
  highlighted,
  image,
}: {
  highlighted: boolean
  image: ContextReportImageItem
}) {
  const [dimensions, setDimensions] = useState<null | string>(null)

  return (
    <article
      className={cn(s.imageCard, highlighted && s.highlightOutline)}
      data-report-item-id={image.id}
    >
      <div className={s.imageThumb}>
        <img
          alt={image.name}
          className={s.imageImg}
          loading="lazy"
          src={image.dataUrl}
          onLoad={(event) => {
            const element = event.currentTarget
            if (element.naturalWidth && element.naturalHeight) {
              setDimensions(`${element.naturalWidth}×${element.naturalHeight}`)
            }
          }}
        />
      </div>
      <div className={s.imageBody}>
        <div className={s.imageName} title={image.name}>
          {image.title}
        </div>
        <div className={s.imageSource} title={image.sourceLabel}>
          {image.sourceLabel}
          {dimensions ? ` · ${dimensions}` : ""}
        </div>
      </div>
    </article>
  )
}
