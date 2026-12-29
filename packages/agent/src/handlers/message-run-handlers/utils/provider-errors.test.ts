import { describe, expect, it } from "vitest"

import {
  getProviderRetryDelay,
  getRetryableProviderError,
  isRateLimitError,
  UnfinishedReplyError,
} from "./provider-errors"

describe("isRateLimitError", () => {
  it("detects HTTP 429 errors from different SDKs", () => {
    expect(isRateLimitError({ status: 429 })).toBe(true)
    expect(isRateLimitError({ statusCode: 429 })).toBe(true)
    expect(isRateLimitError({ status_code: 429 })).toBe(true)
    expect(isRateLimitError(new Error("429 Too Many Requests"))).toBe(true)
    expect(isRateLimitError(new Error("Rate limit exceeded"))).toBe(true)
    expect(isRateLimitError(new Error("401 Unauthorized"))).toBe(false)
    expect(isRateLimitError("429")).toBe(false)
  })
})

describe("getRetryableProviderError", () => {
  it("detects rate limits and overload, with Retry-After", () => {
    expect(getRetryableProviderError({ status: 429 })).toEqual({
      kind: "rate_limit",
    })
    expect(getRetryableProviderError({ status: 529 })).toEqual({
      kind: "overloaded",
    })
    expect(getRetryableProviderError(new Error("Overloaded"))).toEqual({
      kind: "overloaded",
    })
    expect(
      getRetryableProviderError({
        headers: { "retry-after": "20" },
        status: 429,
      }),
    ).toEqual({ kind: "rate_limit", retryAfterMs: 20_000 })
    expect(getRetryableProviderError({ status: 401 })).toBeNull()
  })
})

describe("getRetryableProviderError kinds", () => {
  it.each([
    [{ status: 500 }, "server_error"],
    [{ statusCode: 502 }, "server_error"],
    // Sent mid-stream by OpenAI-compatible providers.
    [{ code: 504, message: "Timed out" }, "server_error"],
    [{ type: "server_error" }, "server_error"],
    [{ code: 429 }, "rate_limit"],
    [{ message: "Too many requests", status_code: 429 }, "rate_limit"],
    [
      {
        message: '{"error":{"message":"Internal server error"}}',
        status_code: 500,
      },
      "server_error",
    ],
    [
      {
        message: '{"error":{"message":"Bad gateway"}}',
        status_code: 502,
      },
      "server_error",
    ],
    [
      {
        message: '{"error":{"message":"Service unavailable"}}',
        status_code: 503,
      },
      "overloaded",
    ],
    [new TypeError("Failed to fetch"), "connection"],
    [new Error("Connection error."), "connection"],
    [
      new Error("Did not receive done or success response in stream."),
      "connection",
    ],
    [new UnfinishedReplyError(), "connection"],
  ])("sorts %o as %s", (error, kind) => {
    expect(getRetryableProviderError(error)).toEqual({ kind })
  })

  it("does not take a refused request for a lost connection", () => {
    expect(
      getRetryableProviderError({ message: "network error", status: 400 }),
    ).toBeNull()
    expect(
      getRetryableProviderError({ message: "Bad request", status_code: 400 }),
    ).toBeNull()
  })
})

describe("getProviderRetryDelay", () => {
  it("prefers Retry-After and otherwise backs off up to a minute", () => {
    expect(getProviderRetryDelay(1, 2500)).toBe(2500)
    expect(getProviderRetryDelay(1)).toBe(6000)
    expect(getProviderRetryDelay(2)).toBe(12_000)
    expect(getProviderRetryDelay(5)).toBe(60_000)
  })
})
