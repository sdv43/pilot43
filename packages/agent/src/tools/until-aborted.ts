import { MessageRunStoppedError } from "./errors"

/**
 * Runs `start` and settles like its promise, or rejects with
 * {@link MessageRunStoppedError} as soon as the signal aborts. Use it for work
 * that may ignore the signal, so stopping a run never waits for it.
 */
export async function untilAborted<T>(
  signal: AbortSignal,
  start: () => Promise<T>,
): Promise<T> {
  if (signal.aborted) {
    throw new MessageRunStoppedError()
  }

  let onAbort = () => {}
  const aborted = new Promise<never>((_resolve, reject) => {
    onAbort = () => {
      reject(new MessageRunStoppedError())
    }
    signal.addEventListener("abort", onAbort, { once: true })
  })

  try {
    return await Promise.race([start(), aborted])
  } finally {
    signal.removeEventListener("abort", onAbort)
  }
}
