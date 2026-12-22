import { describe, expect, it } from "vitest"

import {
  abortMessageRun,
  abortMessageRunAndWait,
  registerAbortController,
  unregisterAbortController,
} from "./abort-registry"

describe("registerAbortController", () => {
  it("registers a controller for the given run id and exposes its signal", () => {
    const controller = new AbortController()

    const signal = registerAbortController("run-1", controller)

    expect(signal).toBe(controller.signal)
    expect(signal.aborted).toBe(false)
  })

  it("replaces a previously registered controller for the same run id", () => {
    const firstController = new AbortController()
    const secondController = new AbortController()

    registerAbortController("run-2", firstController)
    registerAbortController("run-2", secondController)

    expect(abortMessageRun("run-2")).toBe(true)
    expect(secondController.signal.aborted).toBe(true)
    expect(firstController.signal.aborted).toBe(false)
  })
})

describe("abortMessageRun", () => {
  it("aborts the registered controller once", () => {
    const controller = new AbortController()

    registerAbortController("run-3", controller)

    expect(abortMessageRun("run-3")).toBe(true)
    expect(controller.signal.aborted).toBe(true)
    expect(abortMessageRun("run-3")).toBe(false)
  })

  it("returns false when no controller is registered for the given id", () => {
    expect(abortMessageRun("missing-run")).toBe(false)
  })
})

describe("abortMessageRunAndWait", () => {
  it("waits for a loop that was aborted before", async () => {
    const controller = new AbortController()
    let settled = false

    registerAbortController("run-5", controller)
    abortMessageRun("run-5")
    const pending = abortMessageRunAndWait("run-5").then(() => {
      settled = true
    })

    await Promise.resolve()
    expect(settled).toBe(false)

    unregisterAbortController("run-5", controller)
    await pending
    expect(settled).toBe(true)
  })
})

describe("unregisterAbortController", () => {
  it("removes a registered controller without aborting it", () => {
    const controller = new AbortController()

    registerAbortController("run-4", controller)
    unregisterAbortController("run-4")

    expect(abortMessageRun("run-4")).toBe(false)
    expect(controller.signal.aborted).toBe(false)
  })
})
