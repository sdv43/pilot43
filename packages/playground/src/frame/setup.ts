import type { SetupContext } from "../shared/types"

const nativeRoleSelectors: Record<string, string> = {
  button: 'button, [role="button"]',
  checkbox: 'input[type="checkbox"], [role="checkbox"]',
  combobox: 'select, input[role="combobox"], [role="combobox"]',
  dialog: 'dialog, [role="dialog"]',
  group: 'fieldset, [role="group"]',
  link: 'a[href], [role="link"]',
  main: 'main, [role="main"]',
  radio: 'input[type="radio"], [role="radio"]',
  switch: 'input[type="checkbox"][role="switch"], [role="switch"]',
  textbox: 'input:not([type]), input[type="text"], textarea, [role="textbox"]',
}

function isVisible(el: Element): el is HTMLElement {
  return el instanceof HTMLElement && el.getClientRects().length > 0
}

function isEnabled(el: Element): boolean {
  if (el instanceof HTMLButtonElement || el instanceof HTMLInputElement) {
    return !el.disabled
  }
  return el.getAttribute("aria-disabled") !== "true"
}

function accessibleName(el: HTMLElement): string {
  const ariaLabel = el.getAttribute("aria-label")
  if (ariaLabel) return ariaLabel.trim()

  const labelledBy = el.getAttribute("aria-labelledby")
  if (labelledBy) {
    const doc = el.ownerDocument
    const parts = labelledBy
      .split(/\s+/)
      .map((id) => doc.getElementById(id)?.textContent?.trim() ?? "")
      .filter(Boolean)
    if (parts.length > 0) return parts.join(" ")
  }

  if (el instanceof HTMLInputElement && el.labels?.length) {
    return Array.from(el.labels)
      .map((label) => label.textContent?.trim() ?? "")
      .join(" ")
      .trim()
  }

  return (el.textContent ?? "").replace(/\s+/g, " ").trim()
}

function matchesText(text: string, pattern: RegExp | string): boolean {
  if (typeof pattern === "string") {
    return text.toLowerCase().includes(pattern.toLowerCase())
  }
  pattern.lastIndex = 0
  return pattern.test(text)
}

function queryByRole(
  doc: Document,
  role: string,
  name?: RegExp | string,
): HTMLElement[] {
  const selector = nativeRoleSelectors[role] ?? `[role="${role}"]`
  return Array.from(doc.querySelectorAll(selector))
    .filter(isVisible)
    .filter((el) =>
      name === undefined ? true : matchesText(accessibleName(el), name),
    )
}

function queryByText(doc: Document, pattern: RegExp | string): HTMLElement[] {
  const all = Array.from(
    doc.querySelectorAll("body *:not(script):not(style):not(svg):not(path)"),
  ).filter(isVisible)

  const matched = all.filter((el) =>
    matchesText((el.textContent ?? "").replace(/\s+/g, " ").trim(), pattern),
  )

  return matched.filter(
    (el) =>
      !Array.from(el.children).some((child) =>
        matchesText(
          (child.textContent ?? "").replace(/\s+/g, " ").trim(),
          pattern,
        ),
      ),
  )
}

async function waitUntil<T>(
  check: () => null | T | undefined,
  description: string,
  timeoutMs = 4_000,
): Promise<T> {
  const start = Date.now()
  for (;;) {
    const value = check()
    if (value) return value
    if (Date.now() - start > timeoutMs) {
      throw new Error(
        `Timed out after ${timeoutMs}ms waiting for ${description}`,
      )
    }
    await new Promise((resolve) => setTimeout(resolve, 40))
  }
}

/**
 * Scrolls only scrollable containers inside the iframe's own document, so
 * scrolling an inner list never scrolls the outer playground page.
 */
function scrollWithinFrame(doc: Document, el: Element): void {
  let current = el.parentElement
  while (current && current !== doc.body && current !== doc.documentElement) {
    if (current.scrollHeight > current.clientHeight + 2) {
      const style = current.ownerDocument.defaultView?.getComputedStyle(current)
      const overflowY = style?.overflowY ?? ""
      if (
        overflowY === "auto" ||
        overflowY === "scroll" ||
        overflowY === "overlay"
      ) {
        const parentRect = current.getBoundingClientRect()
        const elRect = el.getBoundingClientRect()
        const delta =
          elRect.top -
          parentRect.top -
          parentRect.height / 2 +
          elRect.height / 2
        current.scrollTop += delta
      }
    }
    current = current.parentElement
  }

  const rootScroller = doc.scrollingElement
  if (
    rootScroller &&
    rootScroller.scrollHeight > rootScroller.clientHeight + 2
  ) {
    const docRect = doc.documentElement.getBoundingClientRect()
    const elRect = el.getBoundingClientRect()
    rootScroller.scrollTop +=
      elRect.top - docRect.top - doc.documentElement.clientHeight / 2
  }
}

function clickElement(doc: Document, el: Element): void {
  scrollWithinFrame(doc, el)
  const rect = el.getBoundingClientRect()
  const cx = rect.left + rect.width / 2
  const cy = rect.top + rect.height / 2
  const hit = doc.elementFromPoint(cx, cy)
  const target: Element = hit && (el === hit || el.contains(hit)) ? hit : el

  const view = doc.defaultView ?? window
  const init: MouseEventInit = {
    bubbles: true,
    cancelable: true,
    clientX: cx,
    clientY: cy,
    view,
  }

  for (const type of ["pointerdown", "mousedown"] as const) {
    const Ctor = type === "pointerdown" ? view.PointerEvent : view.MouseEvent
    target.dispatchEvent(new Ctor(type, init))
  }
  for (const type of ["pointerup", "mouseup"] as const) {
    const Ctor = type === "pointerup" ? view.PointerEvent : view.MouseEvent
    target.dispatchEvent(new Ctor(type, init))
  }

  if (target instanceof HTMLElement) {
    target.click()
  } else {
    target.dispatchEvent(new view.MouseEvent("click", init))
  }
}

function setNativeValue(
  el: HTMLInputElement | HTMLTextAreaElement,
  value: string,
): void {
  el.focus()
  const proto =
    el instanceof HTMLInputElement
      ? HTMLInputElement.prototype
      : HTMLTextAreaElement.prototype
  const descriptor = Object.getOwnPropertyDescriptor(proto, "value")
  descriptor?.set?.call(el, value)
  el.setSelectionRange(value.length, value.length)
  el.dispatchEvent(new Event("input", { bubbles: true }))
  el.dispatchEvent(new Event("change", { bubbles: true }))
}

export function createSetupContext(doc: Document, win: Window): SetupContext {
  const sleep = (ms: number) =>
    new Promise<void>((resolve) => setTimeout(resolve, ms))

  const queryTestId = (testId: string) =>
    doc.querySelector<HTMLElement>(`[data-testid="${CSS.escape(testId)}"]`)

  const visibleTestIds = (testId: string) =>
    Array.from(
      doc.querySelectorAll<HTMLElement>(
        `[data-testid="${CSS.escape(testId)}"]`,
      ),
    ).filter(isVisible)

  const ctx: SetupContext = {
    document: doc,
    window: win,
    sleep,
    waitForRole: (role, name, timeoutMs) =>
      waitUntil(
        () => queryByRole(doc, role, name)[0],
        `role "${role}"${name ? ` named ${String(name)}` : ""}`,
        timeoutMs,
      ),
    waitForTestId: (testId, timeoutMs) =>
      waitUntil(
        () => visibleTestIds(testId)[0],
        `testid "${testId}"`,
        timeoutMs,
      ),
    waitForText: (text, timeoutMs) =>
      waitUntil(
        () => queryByText(doc, text)[0],
        `text ${String(text)}`,
        timeoutMs,
      ),
    queryTestId,
    queryAllTestId: visibleTestIds,
    click: (el) => clickElement(doc, el),
    clickTestId: async (testId, index = 0) => {
      const el = await waitUntil(() => {
        const candidate = visibleTestIds(testId)[index]
        return candidate && isEnabled(candidate) ? candidate : null
      }, `enabled testid "${testId}" (index ${index})`)
      clickElement(doc, el)
      await sleep(60)
    },
    clickRole: async (role, name) => {
      const el = await waitUntil(
        () => {
          const candidate = queryByRole(doc, role, name)[0]
          return candidate && isEnabled(candidate) ? candidate : null
        },
        `enabled role "${role}"${name ? ` named ${String(name)}` : ""}`,
      )
      clickElement(doc, el)
      await sleep(60)
    },
    clickText: async (text) => {
      const el = await waitUntil(
        () => {
          const found = queryByText(doc, text)
          const clickable = found.find((item) =>
            item.closest("button, a, [role='button'], [role='menuitemradio']"),
          )
          return (
            (clickable?.closest(
              "button, a, [role='button'], [role='menuitemradio']",
            ) as HTMLElement | null) ?? found[0]
          )
        },
        `text ${String(text)}`,
      )
      clickElement(doc, el)
      await sleep(60)
    },
    fill: (el, value) => setNativeValue(el, value),
    fillTestId: async (testId, value) => {
      const el = await ctx.waitForTestId(testId)
      if (!(
        el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement
      )) {
        throw new Error(`Element with testid "${testId}" is not an input`)
      }
      setNativeValue(el, value)
      await sleep(40)
    },
    selectTestId: async (testId, value) => {
      const el = await ctx.waitForTestId(testId)
      if (!(el instanceof HTMLSelectElement)) {
        throw new Error(`Element with testid "${testId}" is not a select`)
      }
      el.focus()
      el.value = value
      el.dispatchEvent(new Event("change", { bubbles: true }))
      await sleep(40)
    },
    press: async (key) => {
      const target = doc.activeElement ?? doc.body
      for (const type of ["keydown", "keyup"]) {
        target.dispatchEvent(
          new KeyboardEvent(type, {
            bubbles: true,
            cancelable: true,
            key,
          }),
        )
      }
      if (key === "Escape") {
        const popovers = Array.from(
          doc.querySelectorAll<HTMLElement>(":popover-open"),
        )
        for (const popover of popovers) {
          try {
            popover.hidePopover()
          } catch {
            popover.removeAttribute("data-open")
          }
        }
        const dialogs = Array.from(
          doc.querySelectorAll<HTMLDialogElement>("dialog[open]"),
        )
        const top = dialogs.at(-1)
        if (top) top.close()
      }
      await sleep(30)
    },
    scrollToTestId: async (testId, index = 0) => {
      const el = await waitUntil(
        () => visibleTestIds(testId)[index],
        `testid "${testId}" (index ${index})`,
      )
      scrollWithinFrame(doc, el)
    },
    scrollToText: async (text) => {
      const el = await waitUntil(
        () => queryByText(doc, text)[0],
        `text ${String(text)}`,
      )
      scrollWithinFrame(doc, el)
    },
    setInputFile: async (testId, file) => {
      const el = await waitUntil(
        () => queryTestId(testId),
        `file input "${testId}"`,
      )
      if (!(el instanceof HTMLInputElement)) {
        throw new Error(`Element with testid "${testId}" is not an input`)
      }
      const transfer = new DataTransfer()
      transfer.items.add(file)
      el.files = transfer.files
      el.dispatchEvent(new Event("change", { bubbles: true }))
      await sleep(60)
    },
  }

  return ctx
}
