import type { ProviderFailureKind } from "@pilot43/protocol"

/** Automatic retries of a failed request before giving up or asking the user. */
export const maxProviderRetries = 3

/** The provider closed the stream without finishing the reply. */
export class UnfinishedReplyError extends Error {
  constructor() {
    super(
      "The model's response ended unexpectedly. The connection may have dropped.",
    )
    this.name = "UnfinishedReplyError"
  }
}

interface ProviderErrorFields {
  code?: unknown
  headers?: unknown
  message?: unknown
  name?: unknown
  status?: unknown
  status_code?: unknown
  statusCode?: unknown
  type?: unknown
}

/**
 * HTTP status of a provider error. SDKs expose it under different names, and
 * errors sent mid-stream may only carry it as their code.
 */
function getErrorStatus({
  code,
  status,
  statusCode,
  status_code,
}: ProviderErrorFields) {
  return [status, statusCode, status_code, code].find(
    (value) => typeof value === "number",
  )
}

/** Whether the provider rejected the request because of a rate limit (429). */
export function isRateLimitError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false
  }

  const fields = error as ProviderErrorFields

  return (
    getErrorStatus(fields) === 429 ||
    (typeof fields.message === "string" &&
      /\b429\b|rate[ -]?limit/i.test(fields.message))
  )
}

/** Failures of `fetch` and the SDKs when no (full) response was received. */
const connectionErrorPattern =
  /^connection error|unable to make request|failed to fetch|fetch failed|network ?error|connection (was )?(aborted|closed|lost|reset)|request timed out/i

/** Ollama's error when its stream ends before a done or success response. */
const ollamaEofMessage = "Did not receive done or success response in stream."

/**
 * Failures worth sending the request again for, with the provider's
 * Retry-After when it sent one: rate limits (429), overload (529, 503), other
 * server errors (500, 502, 504) and lost connections.
 */
export function getRetryableProviderError(
  error: unknown,
): null | { kind: ProviderFailureKind; retryAfterMs?: number } {
  if (typeof error !== "object" || error === null) {
    return null
  }

  const fields = error as ProviderErrorFields
  const status = getErrorStatus(fields)
  const text = typeof fields.message === "string" ? fields.message : ""
  const retryAfterMs = parseRetryAfter(fields.headers)
  const extra = retryAfterMs !== undefined ? { retryAfterMs } : {}

  if (isRateLimitError(error)) {
    return { kind: "rate_limit", ...extra }
  }

  if (status === 529 || status === 503 || /\b529\b|overloaded/i.test(text)) {
    return { kind: "overloaded", ...extra }
  }

  if (
    status === 500 ||
    status === 502 ||
    status === 504 ||
    fields.type === "server_error"
  ) {
    return { kind: "server_error", ...extra }
  }

  if (
    error instanceof UnfinishedReplyError ||
    (status === undefined &&
      (text.includes(ollamaEofMessage) || connectionErrorPattern.test(text)))
  ) {
    return { kind: "connection" }
  }

  return null
}

/** Retry-After header (seconds or an HTTP date) in ms, capped at 2 minutes. */
function parseRetryAfter(headers: unknown): number | undefined {
  let value: unknown

  if (headers instanceof Headers) {
    value = headers.get("retry-after")
  } else if (typeof headers === "object" && headers !== null) {
    value = (headers as Record<string, unknown>)["retry-after"]
  }

  if (typeof value !== "string" || !value.trim()) {
    return undefined
  }

  const seconds = Number(value)
  const ms = Number.isFinite(seconds)
    ? seconds * 1000
    : Date.parse(value) - Date.now()

  return Number.isFinite(ms) && ms >= 0 ? Math.min(ms, 120_000) : undefined
}

/** Delay before an automatic retry: Retry-After, else 6s, 12s, 24s… (≤60s). */
export function getProviderRetryDelay(attempt: number, retryAfterMs?: number) {
  return retryAfterMs ?? Math.min(60_000, 6000 * 2 ** (attempt - 1))
}
