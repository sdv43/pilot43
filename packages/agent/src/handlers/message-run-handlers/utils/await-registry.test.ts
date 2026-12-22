import { describe, expect, it } from "vitest"

import { MessageRunStoppedError } from "../../../tools/errors"
import {
  resolveMessageRunAnswer,
  waitForMessageRunAnswer,
} from "./await-registry"

describe("waitForMessageRunAnswer", () => {
  it("returns a promise that can be resolved later", async () => {
    const pending = waitForMessageRunAnswer(
      "run-1",
      new AbortController().signal,
    )

    expect(resolveMessageRunAnswer("run-1", { text: "yes" })).toBe(true)
    await expect(pending).resolves.toEqual({ text: "yes" })
  })

  it("returns false when no pending answer is registered", () => {
    expect(resolveMessageRunAnswer("missing-run", { text: "answer" })).toBe(
      false,
    )
  })

  it("rejects and stops waiting when the run is aborted", async () => {
    const controller = new AbortController()
    const pending = waitForMessageRunAnswer("run-2", controller.signal)

    controller.abort()

    await expect(pending).rejects.toThrow(MessageRunStoppedError)
    expect(resolveMessageRunAnswer("run-2", { text: "late" })).toBe(false)
  })

  it("rejects when the run was aborted before the wait", async () => {
    await expect(
      waitForMessageRunAnswer("run-3", AbortSignal.abort()),
    ).rejects.toThrow(MessageRunStoppedError)
  })
})
