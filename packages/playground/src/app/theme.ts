import { useSyncExternalStore } from "react"

export type ShellTheme = "dark" | "light" | "system"
export type EffectiveTheme = "dark" | "light"

const storageKey = "playground:shell-theme"

function isShellTheme(value: unknown): value is ShellTheme {
  return value === "dark" || value === "light" || value === "system"
}

function readStoredShellTheme(): ShellTheme {
  try {
    const stored = window.localStorage.getItem(storageKey)
    return isShellTheme(stored) ? stored : "system"
  } catch {
    return "system"
  }
}

function applyToDocument(theme: ShellTheme): void {
  if (theme === "system") {
    delete document.documentElement.dataset.theme
  } else {
    document.documentElement.dataset.theme = theme
  }
}

let current: ShellTheme = "system"
const listeners = new Set<() => void>()

export function initShellTheme(): void {
  current = readStoredShellTheme()
  applyToDocument(current)
}

export function setShellTheme(next: ShellTheme): void {
  current = next
  applyToDocument(next)
  try {
    window.localStorage.setItem(storageKey, next)
  } catch {
    // localStorage may be unavailable in restricted contexts.
  }
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot(): ShellTheme {
  return current
}

export function useShellTheme(): ShellTheme {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function effectiveShellTheme(theme: ShellTheme): EffectiveTheme {
  if (theme !== "system") return theme
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light"
}
