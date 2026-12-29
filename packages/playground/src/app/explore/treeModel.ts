import type { BadgeTone, ScenarioTreeNode, TreeFilter } from "../../shared/tree"
import type { ScenarioDefinition } from "../../shared/types"

import {
  buildTreeEntries,
  getDescendantIds,
  matchesScenarioQuery,
  matchesTreeFilter,
  scenarioBadge,
} from "../../shared/tree"

export interface VisibleRow {
  key: string
  parentKey: null | string
  type: "group" | "scenario"
  label: string
  depth: number
  expandable: boolean
  expanded: boolean
  count: number
  scenarioId?: string
  groupKey?: string
  scenario?: ScenarioDefinition
  badgeLabel: string
  badgeTone: BadgeTone
  matched: boolean
}

interface BuildVisibleOptions {
  allScenarios: ScenarioDefinition[]
  filter: TreeFilter
  nodes: ScenarioTreeNode[]
  expandedIds: Set<string>
  query: string
}

export function buildVisibleRows(options: BuildVisibleOptions): VisibleRow[] {
  const { allScenarios, filter, nodes, expandedIds, query } = options
  const isFiltering = query.trim().length > 0 || filter !== "all"

  const passesFilter = (scenario: ScenarioDefinition) =>
    matchesScenarioQuery(scenario, query) && matchesTreeFilter(scenario, filter)

  const subtreeHasMatch = (node: ScenarioTreeNode): boolean => {
    if (passesFilter(node.scenario)) return true
    for (const child of node.children) {
      if (subtreeHasMatch(child)) return true
    }
    return false
  }

  const scenarioCount = (node: ScenarioTreeNode): number => {
    const ids = getDescendantIds(allScenarios, node.scenario.id)
    return 1 + ids.length
  }

  const rows: VisibleRow[] = []

  const pushScenario = (
    node: ScenarioTreeNode,
    depth: number,
    parentKey: null | string,
  ) => {
    if (isFiltering && !subtreeHasMatch(node)) return

    const id = node.scenario.id
    const key = `s:${id}`
    const hasChildren = node.children.length > 0
    const expanded = hasChildren && (isFiltering || expandedIds.has(key))
    const { label: badgeLabel, tone: badgeTone } = scenarioBadge(node.scenario)

    rows.push({
      key,
      parentKey,
      type: "scenario",
      label: node.scenario.title,
      depth,
      expandable: hasChildren,
      expanded,
      count: hasChildren ? scenarioCount(node) - 1 : 0,
      scenarioId: id,
      scenario: node.scenario,
      badgeLabel,
      badgeTone,
      matched: isFiltering && passesFilter(node.scenario),
    })

    if (expanded) pushEntries(node.children, depth + 1, key, id)
  }

  const pushEntries = (
    children: ScenarioTreeNode[],
    depth: number,
    parentKey: string,
    parentScenarioId: string,
  ) => {
    const entries = buildTreeEntries(children, parentScenarioId)
    for (const entry of entries) {
      if (entry.kind === "scenario") {
        pushScenario(entry.node, depth, parentKey)
        continue
      }

      const visibleNodes = isFiltering
        ? entry.nodes.filter(subtreeHasMatch)
        : entry.nodes
      if (visibleNodes.length === 0) continue

      const key = `g:${entry.key}`
      const groupKey = entry.key
      const expanded = isFiltering || expandedIds.has(key)
      rows.push({
        key,
        parentKey,
        type: "group",
        label: entry.label,
        depth,
        expandable: true,
        expanded,
        count: visibleNodes.reduce((sum, n) => sum + scenarioCount(n), 0),
        groupKey,
        badgeLabel: "группа",
        badgeTone: "neutral",
        matched: false,
      })
      if (expanded) {
        for (const child of visibleNodes) {
          pushScenario(child, depth + 1, key)
        }
      }
    }
  }

  for (const root of nodes) {
    pushScenario(root, 0, null)
  }

  return rows
}

export function defaultExpandedKeys(nodes: ScenarioTreeNode[]): string[] {
  const keys = new Set<string>()

  const visitEntries = (children: ScenarioTreeNode[], parentId: string) => {
    for (const entry of buildTreeEntries(children, parentId)) {
      if (entry.kind === "group") {
        keys.add(`g:${entry.key}`)
        for (const child of entry.nodes) visitScenario(child)
      } else {
        visitScenario(entry.node)
      }
    }
  }

  const visitScenario = (node: ScenarioTreeNode) => {
    if (node.children.length > 0) keys.add(`s:${node.scenario.id}`)
    visitEntries(node.children, node.scenario.id)
  }

  for (const root of nodes) visitScenario(root)
  return Array.from(keys)
}

export function rootExpandedKeys(nodes: ScenarioTreeNode[]): string[] {
  return nodes.map((node) => `s:${node.scenario.id}`)
}

/**
 * Ключи узлов и папок-подгрупп вдоль цепочки предков `id` — добавляются в
 * раскрытые при явном переходе к узлу (клик вне дерева, хлебные крошки, поиск).
 */
export function ancestorExpandKeys(
  allScenarios: ScenarioDefinition[],
  id: string,
): string[] {
  const byId = new Map(allScenarios.map((scenario) => [scenario.id, scenario]))
  const keys = new Set<string>()
  const seen = new Set<string>([id])
  let current = byId.get(id)

  while (current?.parent && !seen.has(current.parent)) {
    seen.add(current.parent)
    keys.add(`s:${current.parent}`)
    if (current.subgroup) {
      keys.add(`g:${current.parent}::${current.subgroup}`)
    }
    current = byId.get(current.parent)
  }

  return Array.from(keys)
}
