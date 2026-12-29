import { useEffect, useMemo, useRef, useState } from "react"

import type { ThemeMode } from "../shared/types"

import { FitFrame } from "./FitFrame"
import s from "./LazyFitFrame.module.css"

interface LazyFitFrameProps {
  src: string
  title: string
  frameWidth: number
  frameHeight: number
  boxHeight: number
  theme?: ThemeMode
  placeholderLabel?: string
}

export function LazyFitFrame({
  boxHeight,
  frameHeight,
  frameWidth,
  placeholderLabel = "Превью загрузится при прокрутке",
  src,
  theme,
  title,
}: LazyFitFrameProps) {
  const nodeRef = useRef<HTMLDivElement>(null)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    const node = nodeRef.current
    if (!node || mounted) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setMounted(true)
          observer.disconnect()
        }
      },
      { rootMargin: "600px" },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [mounted])

  const stableKey = useMemo(() => {
    const url = new URL(src, window.location.origin)
    url.searchParams.delete("theme")
    return `${url.pathname}${url.search}${url.hash}`
  }, [src])

  return (
    <div ref={nodeRef}>
      {mounted ? (
        <FitFrame
          key={stableKey}
          boxHeight={boxHeight}
          frameHeight={frameHeight}
          frameWidth={frameWidth}
          src={src}
          theme={theme}
          title={title}
        />
      ) : (
        <div className={s.placeholder} style={{ height: boxHeight }}>
          <span>{placeholderLabel}</span>
        </div>
      )}
    </div>
  )
}
