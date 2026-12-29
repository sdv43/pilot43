import type { SubgroupGroup } from "../../shared/tree"
import type { ScenarioDefinition } from "../../shared/types"

export interface LayoutBox {
  x: number
  y: number
  w: number
  h: number
}

export interface LayoutItem {
  scenario: ScenarioDefinition
  box: LayoutBox
}

export interface LayoutColumn {
  label: string
  header: LayoutBox
  items: LayoutItem[]
  action: LayoutBox
}

export interface BranchLayout {
  width: number
  height: number
  root: LayoutBox
  rootAction: LayoutBox
  columns: LayoutColumn[]
  solidPaths: string[]
  dashedPaths: string[]
}

export function roundedPolyline(
  points: [number, number][],
  radius = 10,
): string {
  if (points.length === 0) return ""
  if (points.length === 1) return `M ${points[0][0]} ${points[0][1]}`

  const parts = [`M ${points[0][0]} ${points[0][1]}`]
  for (let i = 1; i < points.length - 1; i++) {
    const [px, py] = points[i - 1]
    const [cx, cy] = points[i]
    const [nx, ny] = points[i + 1]
    const d1 = Math.hypot(cx - px, cy - py) || 1
    const d2 = Math.hypot(nx - cx, ny - cy) || 1
    const r1 = Math.min(radius, d1 / 2)
    const r2 = Math.min(radius, d2 / 2)
    const ax = cx - ((cx - px) / d1) * r1
    const ay = cy - ((cy - py) / d1) * r1
    const bx = cx + ((nx - cx) / d2) * r2
    const by = cy + ((ny - cy) / d2) * r2
    parts.push(
      `L ${round1(ax)} ${round1(ay)} Q ${cx} ${cy} ${round1(bx)} ${round1(by)}`,
    )
  }
  const last = points[points.length - 1]
  parts.push(`L ${last[0]} ${last[1]}`)
  return parts.join(" ")
}

function round1(n: number): number {
  return Math.round(n * 10) / 10
}

export function layoutBranch(groups: SubgroupGroup[]): BranchLayout {
  const rootW = 460
  const rootH = 236
  const groupW = 324
  const groupGap = 28
  const groupHeaderH = 44
  const cardW = 296
  const cardH = 114
  const cardStep = 130
  const actionH = 40

  const n = Math.max(1, groups.length)
  const groupsTotalW = n * groupW + (n - 1) * groupGap
  const width = Math.max(rootW + 120, groupsTotalW + 120)
  const rootX = Math.round((width - rootW) / 2)
  const rootY = 32
  const busY = rootY + rootH + 40
  const headerY = busY + 30
  const itemsY = headerY + groupHeaderH + 20

  const rootBox: LayoutBox = { x: rootX, y: rootY, w: rootW, h: rootH }
  const rootCx = rootX + rootW / 2
  const rootBottom = rootY + rootH

  const solidPaths: string[] = []
  const dashedPaths: string[] = []
  const columns: LayoutColumn[] = []

  let maxBottom = rootBottom

  groups.forEach((group, index) => {
    const gx = Math.round(
      (width - groupsTotalW) / 2 + index * (groupW + groupGap),
    )
    const gcx = gx + groupW / 2
    const header: LayoutBox = { x: gx, y: headerY, w: groupW, h: groupHeaderH }
    solidPaths.push(
      roundedPolyline([
        [rootCx, rootBottom],
        [rootCx, busY],
        [gcx, busY],
        [gcx, headerY],
      ]),
    )

    const railX = gx + 13
    const cardX = gx + 28
    const items: LayoutItem[] = group.items.map((scenario, j) => ({
      scenario,
      box: { x: cardX, y: itemsY + j * cardStep, w: cardW, h: cardH },
    }))

    const action: LayoutBox = {
      x: cardX,
      y: itemsY + items.length * cardStep,
      w: cardW,
      h: actionH,
    }

    const lastItemMid =
      items.length > 0
        ? items[items.length - 1].box.y + cardH / 2
        : headerY + groupHeaderH

    if (items.length > 0) {
      solidPaths.push(
        `M ${railX} ${headerY + groupHeaderH} L ${railX} ${lastItemMid}`,
      )
      for (const item of items) {
        const midY = item.box.y + cardH / 2
        solidPaths.push(`M ${railX} ${midY} L ${cardX} ${midY}`)
      }
      dashedPaths.push(
        `M ${railX} ${lastItemMid} L ${railX} ${action.y + actionH / 2}`,
      )
    } else {
      dashedPaths.push(
        `M ${railX} ${headerY + groupHeaderH} L ${railX} ${action.y + actionH / 2}`,
      )
    }
    dashedPaths.push(
      `M ${railX} ${action.y + actionH / 2} L ${cardX} ${action.y + actionH / 2}`,
    )

    maxBottom = Math.max(maxBottom, action.y + actionH)
    columns.push({ label: group.label, header, items, action })
  })

  const emptyRootAction: LayoutBox = {
    x: rootX + 24,
    y: rootBottom + 28,
    w: rootW - 48,
    h: 44,
  }
  if (groups.length === 0) {
    dashedPaths.push(
      `M ${rootCx} ${rootBottom} L ${rootCx} ${emptyRootAction.y}`,
    )
    maxBottom = emptyRootAction.y + emptyRootAction.h
  }

  return {
    width,
    height: maxBottom + 48,
    root: rootBox,
    rootAction: emptyRootAction,
    columns,
    solidPaths,
    dashedPaths,
  }
}
