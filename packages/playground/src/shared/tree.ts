import type { ScenarioDefinition } from "./types"

export interface ScenarioTreeNode {
  scenario: ScenarioDefinition
  children: ScenarioTreeNode[]
  depth: number
}

export type TreeFilter = "all" | "dialogs" | "errors"

export interface SubgroupGroup {
  label: string
  items: ScenarioDefinition[]
}

export type BadgeTone =
  "accent" | "amber" | "blue" | "danger" | "green" | "neutral"

export function buildScenarioForest(
  list: ScenarioDefinition[],
): ScenarioTreeNode[] {
  const nodes = new Map<string, ScenarioTreeNode>(
    list.map((item) => [item.id, { scenario: item, children: [], depth: 0 }]),
  )

  const resolvedParent = new Map<string, string>()
  const roots: ScenarioTreeNode[] = []
  for (const item of list) {
    const node = nodes.get(item.id)
    if (!node) continue

    let closesCycle = false
    const seen = new Set<string>()
    let cursor: string | undefined = item.parent
    while (cursor && !seen.has(cursor)) {
      if (cursor === item.id) {
        closesCycle = true
        break
      }
      seen.add(cursor)
      cursor = resolvedParent.get(cursor)
    }

    const parentNode =
      item.parent && item.parent !== item.id && !closesCycle
        ? nodes.get(item.parent)
        : undefined
    if (parentNode) {
      parentNode.children.push(node)
      resolvedParent.set(item.id, parentNode.scenario.id)
    } else {
      roots.push(node)
      resolvedParent.set(item.id, item.id)
    }
  }

  const assignDepth = (node: ScenarioTreeNode, depth: number) => {
    node.depth = depth
    for (const child of node.children) assignDepth(child, depth + 1)
  }
  for (const root of roots) assignDepth(root, 0)

  return roots
}

export function findTreeNode(
  nodes: ScenarioTreeNode[],
  id: string,
): ScenarioTreeNode | undefined {
  for (const node of nodes) {
    if (node.scenario.id === id) return node
    const found = findTreeNode(node.children, id)
    if (found) return found
  }
  return undefined
}

export function getAncestorIds(
  list: ScenarioDefinition[],
  id: string,
): string[] {
  const byId = new Map(list.map((item) => [item.id, item]))
  const result: string[] = []
  const seen = new Set<string>([id])
  let cursor = byId.get(id)?.parent

  while (cursor && !seen.has(cursor)) {
    const parent = byId.get(cursor)
    if (!parent) break
    seen.add(cursor)
    result.unshift(parent.id)
    cursor = parent.parent
  }
  return result
}

export function getRootScenario(
  list: ScenarioDefinition[],
  id: string,
): ScenarioDefinition {
  const byId = new Map(list.map((item) => [item.id, item]))
  const ancestors = getAncestorIds(list, id)
  const rootId = ancestors[0] ?? id
  return byId.get(rootId) ?? byId.get(id) ?? list[0]
}

export function getDescendantIds(
  list: ScenarioDefinition[],
  id: string,
): string[] {
  const childrenByParent = new Map<string, ScenarioDefinition[]>()
  for (const item of list) {
    if (!item.parent) continue
    const bucket = childrenByParent.get(item.parent) ?? []
    bucket.push(item)
    childrenByParent.set(item.parent, bucket)
  }

  const result: string[] = []
  const seen = new Set<string>([id])
  const visit = (current: string) => {
    for (const child of childrenByParent.get(current) ?? []) {
      if (seen.has(child.id)) continue
      seen.add(child.id)
      result.push(child.id)
      visit(child.id)
    }
  }
  visit(id)
  return result
}

export function groupBySubgroup(
  items: ScenarioDefinition[],
  fallbackLabel = "Состояния",
): SubgroupGroup[] {
  const groups: SubgroupGroup[] = []
  const indexByLabel = new Map<string, number>()

  for (const item of items) {
    const label = item.subgroup?.trim() || fallbackLabel
    const existing = indexByLabel.get(label)
    if (existing !== undefined) {
      groups[existing].items.push(item)
    } else {
      indexByLabel.set(label, groups.length)
      groups.push({ label, items: [item] })
    }
  }

  return groups
}

export type TreeEntry =
  | {
      kind: "group"
      key: string
      label: string
      parentId: string
      nodes: ScenarioTreeNode[]
    }
  | { kind: "scenario"; node: ScenarioTreeNode }

export function buildTreeEntries(
  nodes: ScenarioTreeNode[],
  parentId: string,
): TreeEntry[] {
  const entries: TreeEntry[] = []
  const groupIndexByLabel = new Map<string, number>()

  for (const node of nodes) {
    const label = node.scenario.subgroup?.trim()
    if (!label) {
      entries.push({ kind: "scenario", node })
      continue
    }

    const existing = groupIndexByLabel.get(label)
    if (existing !== undefined) {
      const entry = entries[existing]
      if (entry.kind === "group") entry.nodes.push(node)
    } else {
      groupIndexByLabel.set(label, entries.length)
      entries.push({
        kind: "group",
        key: `${parentId}::${label}`,
        label,
        parentId,
        nodes: [node],
      })
    }
  }

  return entries
}

export function scenarioBadge(scenario: ScenarioDefinition): {
  label: string
  tone: BadgeTone
} {
  const tags = scenario.tags ?? []
  if (!scenario.parent) return { label: "базовый", tone: "accent" }
  if (tags.includes("dialog")) return { label: "диалог", tone: "amber" }
  if (tags.includes("error") || tags.includes("danger")) {
    return { label: "ошибка", tone: "danger" }
  }
  if (tags.includes("menu")) return { label: "меню", tone: "blue" }
  if (tags.includes("streaming") || tags.includes("running")) {
    return { label: "стриминг", tone: "green" }
  }
  if (tags.includes("approval") || tags.includes("followup")) {
    return { label: "ввод", tone: "accent" }
  }
  return { label: "состояние", tone: "neutral" }
}

export function matchesScenarioQuery(
  scenario: ScenarioDefinition,
  query: string,
): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  const haystack = [
    scenario.title,
    scenario.id,
    scenario.description ?? "",
    scenario.route ?? "",
    scenario.reportSection ?? "",
    scenario.subgroup ?? "",
    ...(scenario.tags ?? []),
  ]
    .join(" ")
    .toLowerCase()
  return q
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word))
}

export function matchesTreeFilter(
  scenario: ScenarioDefinition,
  filter: TreeFilter,
): boolean {
  if (filter === "all") return true
  const { tone } = scenarioBadge(scenario)
  if (filter === "errors") return tone === "danger"
  if (filter === "dialogs") return tone === "blue" || tone === "amber"
  return true
}
