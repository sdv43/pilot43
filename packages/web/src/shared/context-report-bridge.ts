import type {
  ContextReportDraftSnapshot,
  ContextReportModelRef,
} from "@pilot43/protocol"

import { contextReportChannelName } from "@pilot43/protocol"
import { useEffect, useState } from "react"

import { buildMessagePayload } from "../app/components/Footer/components/BottomBar/utils"
import { useFooterStore } from "../app/components/Footer/store"
import { isContextReportChannelMessage } from "./context-report"

const heartbeatIntervalMs = 10_000
const activeWindowMs = 20_000
const publishThrottleMs = 300

/**
 * Side panel side of the draft bridge: answers context report tabs' `hello`
 * requests with the current composer payload and keeps broadcasting updates
 * while at least one report tab is listening. Draft stays in memory and is
 * never written to URLs or persistent storage.
 */
export function useContextReportDraftPublisher(options: {
  chatId: null | string
  model: ContextReportModelRef | null
  workspaceId?: string
}) {
  const chatId = options.chatId
  const modelName = options.model?.name
  const modelProviderId = options.model?.providerId
  const modelContextWindow = options.model?.contextWindow

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") {
      return
    }

    const channel = new BroadcastChannel(contextReportChannelName)
    let lastHelloAt = 0
    let throttleTimer: ReturnType<typeof setTimeout> | undefined

    const buildModel = (): ContextReportModelRef | null => {
      if (!modelName || !modelProviderId) {
        return null
      }
      return {
        name: modelName,
        providerId: modelProviderId,
        ...(modelContextWindow ? { contextWindow: modelContextWindow } : {}),
      }
    }

    const postSnapshot = () => {
      const { attachments, editorValue, toolsState } = useFooterStore.getState()
      const model = buildModel()

      channel.postMessage({
        type: "snapshot",
        chatId,
        draft: buildMessagePayload(editorValue, attachments),
        ...(model ? { model } : {}),
        toolsState,
      })
    }

    channel.onmessage = (event: MessageEvent<unknown>) => {
      if (!isContextReportChannelMessage(event.data)) {
        return
      }
      if (event.data.type !== "hello" || event.data.chatId !== chatId) {
        return
      }

      lastHelloAt = Date.now()
      postSnapshot()
    }

    const unsubscribe = useFooterStore.subscribe(() => {
      if (Date.now() - lastHelloAt > activeWindowMs) {
        return
      }
      if (throttleTimer !== undefined) {
        return
      }

      throttleTimer = setTimeout(() => {
        throttleTimer = undefined
        postSnapshot()
      }, publishThrottleMs)
    })

    postSnapshot()

    return () => {
      unsubscribe()
      if (throttleTimer !== undefined) {
        clearTimeout(throttleTimer)
      }
      channel.close()
    }
  }, [chatId, modelContextWindow, modelName, modelProviderId])
}

/**
 * Context report side of the draft bridge: requests snapshots of `chatId`
 * from an open side panel and returns the latest one (`null` until received).
 */
export function useContextReportDraftSubscriber(chatId: null | string) {
  const [received, setReceived] = useState<null | {
    chatId: null | string
    snapshot: ContextReportDraftSnapshot
  }>(null)

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") {
      return
    }

    const channel = new BroadcastChannel(contextReportChannelName)
    const requestId = crypto.randomUUID()

    const sendHello = () => {
      channel.postMessage({ chatId, requestId, type: "hello" })
    }

    channel.onmessage = (event: MessageEvent<unknown>) => {
      if (!isContextReportChannelMessage(event.data)) {
        return
      }
      if (event.data.type !== "snapshot" || event.data.chatId !== chatId) {
        return
      }

      const { draft, model, toolsState } = event.data
      setReceived({
        chatId,
        snapshot: {
          chatId,
          draft,
          ...(model ? { model } : {}),
          toolsState,
        },
      })
    }

    sendHello()

    const retryTimer = setTimeout(() => {
      channel.postMessage({ chatId, requestId, type: "hello" })
    }, 300)
    const interval = setInterval(() => {
      channel.postMessage({ chatId, requestId, type: "hello" })
    }, heartbeatIntervalMs)

    return () => {
      clearTimeout(retryTimer)
      clearInterval(interval)
      channel.close()
    }
  }, [chatId])

  return received && received.chatId === chatId ? received.snapshot : null
}
