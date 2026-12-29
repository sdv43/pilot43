/**
 * Превью внутри iframe монтируют реальные страницы расширения, которые могут
 * вызывать `scrollIntoView()` или `.focus()`. По умолчанию браузер при этом
 * скроллит и внешнюю страницу дашборда, чтобы «показать» iframe. Здесь оставляем
 * скролл строго внутри документа iframe — расширение при этом не меняется.
 */
export function installFrameScrollIsolation(): void {
  const doc = document
  const win = window

  const scrollInside = (el: Element, arg?: boolean | ScrollIntoViewOptions) => {
    const block: ScrollLogicalPosition =
      typeof arg === "object" && arg?.block
        ? arg.block
        : arg === false
          ? "end"
          : "start"

    const scrollContainer = (container: Element, pr: DOMRect) => {
      const r = el.getBoundingClientRect()
      if (block === "end") {
        container.scrollTop += r.bottom - pr.bottom
      } else if (block === "center") {
        container.scrollTop += r.top - pr.top - (pr.height - r.height) / 2
      } else if (block === "nearest") {
        if (r.top < pr.top) container.scrollTop += r.top - pr.top
        else if (r.bottom > pr.bottom)
          container.scrollTop += r.bottom - pr.bottom
      } else {
        container.scrollTop += r.top - pr.top
      }
    }

    let current = el.parentElement
    while (current && current !== doc.body && current !== doc.documentElement) {
      if (current.scrollHeight > current.clientHeight + 1) {
        const overflowY = win.getComputedStyle(current).overflowY
        if (
          overflowY === "auto" ||
          overflowY === "scroll" ||
          overflowY === "overlay"
        ) {
          scrollContainer(current, current.getBoundingClientRect())
        }
      }
      current = current.parentElement
    }

    const scroller = doc.scrollingElement
    if (scroller) {
      const viewportH = win.innerHeight
      const r = el.getBoundingClientRect()
      if (block === "end") scroller.scrollTop += r.bottom - viewportH
      else if (block === "center")
        scroller.scrollTop += r.top - (viewportH - r.height) / 2
      else if (block === "nearest") {
        if (r.top < 0) scroller.scrollTop += r.top
        else if (r.bottom > viewportH)
          scroller.scrollTop += r.bottom - viewportH
      } else scroller.scrollTop += r.top
    }
  }

  Object.defineProperty(Element.prototype, "scrollIntoView", {
    configurable: true,
    writable: true,
    value: function (this: Element, arg?: boolean | ScrollIntoViewOptions) {
      scrollInside(this, arg)
    },
  })

  // eslint-disable-next-line @typescript-eslint/unbound-method -- вызывается ниже через .call(this)
  const nativeFocus = HTMLElement.prototype.focus

  Object.defineProperty(HTMLElement.prototype, "focus", {
    configurable: true,
    writable: true,
    value: function (this: HTMLElement, options?: FocusOptions) {
      nativeFocus.call(this, { preventScroll: true, ...options })
    },
  })
}
