import type {
  ContextReportDraftSnapshot,
  ContextReportModelRef,
} from "@pilot43/protocol"

import { contextReportChannelName } from "@pilot43/protocol"
import { useEffect, useState } from "react"

import { buildMessagePayload } from "../app/components/Footer/components/BottomBar/utils"
import { useFooterStore } from "../app/components/Footer/store"
import {
  isContextReportChannelMessage,
  matchesContextReportSnapshot,
  shouldReplyToContextReportHello,
} from "./context-report"

const heartbeatIntervalMs = 10_000
const activeWindowMs = 20_000
const publishThrottleMs = 300

/**
 * Side panel side of the draft bridge: answers context report tabs' `hello`
 * requests addressed to `panelId` and keeps broadcasting updates while at
 * least one report tab is listening. Draft stays in memory and is never
 * written to URLs or persistent storage.
 */
export function useContextReportDraftPublisher(options: {
  chatId: null | string
  model: ContextReportModelRef | null
  panelId: string
  workspaceId?: string
}) {
  const chatId = options.chatId
  const panelId = options.panelId
  const workspaceId = options.workspaceId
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
        panelId,
        ...(model ? { model } : {}),
        toolsState,
        ...(workspaceId ? { workspaceId } : {}),
      })
    }

    channel.onmessage = (event: MessageEvent<unknown>) => {
      if (!isContextReportChannelMessage(event.data)) {
        return
      }
      if (
        event.data.type !== "hello" ||
        !shouldReplyToContextReportHello(
          { panelId, ...(workspaceId ? { workspaceId } : {}) },
          event.data,
        )
      ) {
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
        throttleTimer = undefined
      }
      postSnapshot()
      channel.close()
    }
  }, [
    chatId,
    modelContextWindow,
    modelName,
    modelProviderId,
    panelId,
    workspaceId,
  ])
}

/**
 * Context report side of the draft bridge: subscribes to snapshots from the
 * composer identified by `panelId` (even across `chatId` changes) and returns
 * the latest snapshot (`null` until received).
 */
export function useContextReportDraftSubscriber(target: {
  chatId?: null | string
  panelId?: string
  workspaceId?: string
}) {
  const chatId = target.chatId
  const panelId = target.panelId
  const workspaceId = target.workspaceId
  const [snapshot, setSnapshot] = useState<ContextReportDraftSnapshot | null>(
    null,
  )

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") {
      return
    }

    const channel = new BroadcastChannel(contextReportChannelName)
    const requestId = crypto.randomUUID()

    const sendHello = () => {
      channel.postMessage({
        chatId: chatId ?? null,
        panelId: panelId ?? "",
        requestId,
        type: "hello",
        ...(workspaceId ? { workspaceId } : {}),
      })
    }

    channel.onmessage = (event: MessageEvent<unknown>) => {
      if (!isContextReportChannelMessage(event.data)) {
        return
      }
      if (
        event.data.type !== "snapshot" ||
        !matchesContextReportSnapshot(
          {
            chatId,
            ...(panelId ? { panelId } : {}),
            ...(workspaceId ? { workspaceId } : {}),
          },
          event.data,
        )
      ) {
        return
      }

      const { chatId: snapshotChatId, draft, model, toolsState } = event.data
      setSnapshot({
        chatId: snapshotChatId,
        draft,
        ...(model ? { model } : {}),
        toolsState,
      })
    }

    sendHello()

    const retryTimer = setTimeout(sendHello, 300)
    const interval = setInterval(sendHello, heartbeatIntervalMs)

    return () => {
      clearTimeout(retryTimer)
      clearInterval(interval)
      channel.close()
    }
  }, [chatId, panelId, workspaceId])

  return snapshot
}
