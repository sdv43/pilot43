import type { ApiClient } from "@pilot43/protocol"
import type { Store } from "@pilot43/web/store"
import type { ComponentType } from "react"

import type { MockSeed } from "../mock/seed"

export type ThemeMode = "dark" | "light" | "system"

export type ScenarioGroupId =
  "chat" | "report" | "settings" | "skills" | "workspaces"

export interface ScenarioGroup {
  id: ScenarioGroupId
  label: string
}

export interface SetupContext {
  document: Document
  window: Window
  sleep(ms: number): Promise<void>
  waitForRole(
    role: string,
    name?: RegExp | string,
    timeoutMs?: number,
  ): Promise<HTMLElement>
  waitForTestId(testId: string, timeoutMs?: number): Promise<HTMLElement>
  waitForText(text: RegExp | string, timeoutMs?: number): Promise<HTMLElement>
  queryTestId(testId: string): HTMLElement | null
  queryAllTestId(testId: string): HTMLElement[]
  click(el: Element): void
  clickTestId(testId: string, index?: number): Promise<void>
  clickRole(role: string, name?: RegExp | string): Promise<void>
  clickText(text: RegExp | string): Promise<void>
  fill(el: HTMLInputElement | HTMLTextAreaElement, value: string): void
  fillTestId(testId: string, value: string): Promise<void>
  selectTestId(testId: string, value: string): Promise<void>
  press(key: string): Promise<void>
  scrollToTestId(testId: string, index?: number): Promise<void>
  scrollToText(text: RegExp | string): Promise<void>
  setInputFile(testId: string, file: File): Promise<void>
}

export interface ScenarioDefinition {
  id: string
  title: string
  group: ScenarioGroupId
  /** Id базового сценария-родителя. Без `parent` сценарий — корневой основной экран. */
  parent?: string
  /** Подгруппа состояний внутри ветки (например, «Меню и вложения», «Ошибки»). */
  subgroup?: string
  description?: string
  tags?: string[]
  kind: "app" | "report"
  route?: string
  reportSection?: string
  width?: number
  height?: number
  seed?: Partial<MockSeed>
  overrides?: Partial<ApiClient>
  pending?: (keyof ApiClient)[]
  store?: Partial<Store>
  readyTestId?: string
  setup?: (ctx: SetupContext) => Promise<void>
}

export interface PrototypeComponentProps {
  stateId: string
}

export interface PrototypeVariant {
  id: string
  label: string
  summary: string
  pros?: string[]
  cons?: string[]
  component: ComponentType<PrototypeComponentProps>
}

export interface PrototypeState {
  id: string
  label: string
  description?: string
  setup?: (ctx: SetupContext) => Promise<void>
}

export interface PrototypeDefinition {
  id: string
  title: string
  description: string
  status?: "chosen" | "draft"
  width?: number
  height?: number
  states: PrototypeState[]
  variants: PrototypeVariant[]
}

export function definePrototype(
  definition: PrototypeDefinition,
): PrototypeDefinition {
  return definition
}
