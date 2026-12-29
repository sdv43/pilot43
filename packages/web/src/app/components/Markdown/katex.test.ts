/// <reference types="node" />

import katex from "katex"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { describe, expect, it } from "vitest"

const readTextFile = readFileSync as (path: string, encoding: "utf8") => string
const makeResolveRequire = createRequire as (filename: string) => {
  resolve: (id: string) => string
}

describe("KaTeX HTML and CSS consistency", () => {
  it("renders classes from the same katex version whose CSS styles them", () => {
    const html = katex.renderToString("E = mc^2 + \\frac{a_1}{b}", {
      output: "html",
    })

    expect(html).toContain('class="base"')
    expect(html).toContain("strut")
    expect(html).toContain("sizing")
    expect(html).not.toContain("katex-base")

    const requireFromTest = makeResolveRequire(import.meta.url)
    const cssFromWeb = requireFromTest.resolve("katex/dist/katex.min.css")
    const rehypeKatexPath = requireFromTest.resolve("rehype-katex")
    const cssFromRehypeKatex = makeResolveRequire(rehypeKatexPath).resolve(
      "katex/dist/katex.min.css",
    )

    expect(cssFromWeb).toBe(cssFromRehypeKatex)
    expect(katex.version).toMatch(/^0\.16\./)

    const css = readTextFile(cssFromWeb, "utf8")
    for (const selector of [".base", ".strut", ".sizing"]) {
      expect(css).toContain(selector)
    }
    expect(css).not.toContain(".katex-base")
  })
})
