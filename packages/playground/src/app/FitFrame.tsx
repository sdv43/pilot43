import type { Ref } from "react"

import { useEffect, useRef, useState } from "react"

import type { ThemeMode } from "../shared/types"

import s from "./FitFrame.module.css"

interface FitFrameProps {
  src: string
  title: string
  frameWidth: number
  frameHeight: number
  theme?: ThemeMode
  mode?: "fit" | "scale"
  scale?: number
  maxScale?: number
  boxHeight?: number
  iframeRef?: Ref<HTMLIFrameElement>
  onLoad?: () => void
}

export function FitFrame({
  boxHeight,
  frameHeight,
  frameWidth,
  iframeRef,
  maxScale = 1,
  mode = "fit",
  onLoad,
  scale = 1,
  src,
  theme = "light",
  title,
}: FitFrameProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [containerWidth, setContainerWidth] = useState(0)
  // Keep iframe src stable across theme changes so switching theme never reloads it.
  const [initialSrc] = useState(src)

  useEffect(() => {
    const node = containerRef.current
    if (!node) return

    const observer = new ResizeObserver(() => {
      setContainerWidth(node.clientWidth)
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    containerRef.current
      ?.querySelector("iframe")
      ?.contentWindow?.postMessage(
        { theme, type: "playground:set-theme" },
        window.location.origin,
      )
  }, [theme])

  const resolvedScale =
    mode === "scale"
      ? scale
      : containerWidth > 0
        ? Math.min(
            maxScale,
            containerWidth / frameWidth,
            ...(boxHeight ? [boxHeight / frameHeight] : []),
          )
        : maxScale

  const outerHeight = boxHeight ?? Math.round(frameHeight * resolvedScale)

  return (
    <div
      ref={containerRef}
      className={s.viewport}
      data-overflow={
        resolvedScale * frameWidth > containerWidth || mode === "scale"
          ? "auto"
          : "hidden"
      }
      style={{ height: outerHeight }}
    >
      <div
        className={s.sizer}
        style={{
          height: Math.round(frameHeight * resolvedScale),
          width: Math.round(frameWidth * resolvedScale),
        }}
      >
        <iframe
          ref={iframeRef}
          className={s.frame}
          sandbox="allow-downloads allow-forms allow-modals allow-popups allow-same-origin allow-scripts"
          src={initialSrc}
          style={{
            height: frameHeight,
            transform: `scale(${resolvedScale})`,
            width: frameWidth,
          }}
          title={title}
          onLoad={() => {
            containerRef.current
              ?.querySelector("iframe")
              ?.contentWindow?.postMessage(
                { theme, type: "playground:set-theme" },
                window.location.origin,
              )
            onLoad?.()
          }}
        />
      </div>
    </div>
  )
}
