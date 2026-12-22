import type {
  Chat,
  FollowupQuestion,
  MessageAssistant,
  MessageAssistantTool,
  MessageRun,
} from "@pilot43/protocol"

import type { ChatToolCall } from "../models"
import type { AgentStore } from "../storage"
import type {
  Tool,
  ToolCallRequest,
  ToolContext,
  ToolInstructions,
  ToolPolicy,
  ToolResolveContext,
  ToolResult,
  Toolset,
} from "./types"

import { MessageRunStoppedError } from "./errors"
import { parseToolArguments, validateToolArguments } from "./executors/shared"
import { untilAborted } from "./until-aborted"

export interface ToolCallsExecution {
  chatId: Chat["id"]
  messageRunId: MessageRun["id"]
  signal: AbortSignal
  store: AgentStore
  policy?: ToolPolicy
  /**
   * Implements {@link ToolContext.askUser} for the tool call recorded in
   * `entry`.
   */
  askUser: (
    entry: MessageAssistantTool,
    question: FollowupQuestion,
  ) => Promise<string>
  /**
   * Decides whether a call may run, asking the user when the workspace
   * requires approval. Resolves `false` to skip the call. Without it every
   * call runs.
   */
  requestApproval?: (
    entry: MessageAssistantTool,
    tool: Tool,
  ) => Promise<boolean>
  /** Persists progress (a call started or finished) so clients can show it. */
  onToolUpdate?: () => Promise<void>
  /**
   * Returns a model-facing error for a call that must not run (e.g. it
   * repeats earlier calls); the error is recorded as its result instead.
   */
  rejectCall?: (toolCall: ChatToolCall) => string | undefined
  /**
   * The model's reply hit its output token limit, so the arguments of the
   * last call may be cut off.
   */
  outputTruncated?: boolean
}

/**
 * Longest a tool call may run before it is cancelled and fails, unless the
 * tool sets its own {@link Tool.timeoutMs}. Time waiting for approval is not
 * counted.
 */
export const defaultToolTimeoutMs = 120_000

/** Result recorded for a call the user denied. */
export const deniedToolResult = {
  error: "The user denied this tool call.",
  ok: false,
}

/** Result recorded for a call that never finished before the run ended. */
export const interruptedToolResult = {
  error:
    "The call was interrupted before it finished. It may or may not have taken effect; check before making it again.",
  ok: false,
}

/**
 * Resolves the tools available to the model in a chat: the enabled built-in
 * tools followed by the tools of the toolset's providers.
 *
 * Hidden built-in tools are always enabled. Other built-in tools follow the
 * chat's per-tool override, falling back to the tool's default. Providers
 * apply their own enablement rules and return only enabled tools.
 */
export async function getEnabledTools(
  chat: Chat,
  toolset: Toolset,
  context: ToolResolveContext,
): Promise<Tool[]> {
  const enabledByToolName = new Map(
    chat.settings.tools.map((tool) => [tool.name, tool.enabled]),
  )

  const builtin = toolset.tools.filter(
    (tool) =>
      tool.definition.hidden ||
      (enabledByToolName.get(tool.definition.name) ??
        tool.definition.defaultEnabled ??
        true),
  )

  const provided = await Promise.all(
    toolset.providers.map((provider) => provider.resolveTools(chat, context)),
  )

  return [...builtin, ...provided.flat()]
}

/**
 * Collects the usage instructions of the toolset's providers for a chat (see
 * {@link ToolProvider.resolveInstructions}).
 */
export async function getToolInstructions(
  chat: Chat,
  toolset: Toolset,
  context: ToolResolveContext,
): Promise<ToolInstructions[]> {
  const instructions = await Promise.all(
    toolset.providers.map(
      (provider) =>
        provider.resolveInstructions?.(chat, context) ?? Promise.resolve([]),
    ),
  )

  return instructions.flat()
}

/**
 * Executes the tool calls of one model round trip and records their results
 * on the assistant message. Sequential tools run first, one at a time in call
 * order; the remaining calls then run concurrently and are recorded in call
 * order. Validation and execution errors are captured per call so one failure
 * never aborts the whole batch.
 *
 * Returns `stopped: true` when the run was stopped while a tool ran or waited
 * for the user; calls that haven't started by then are not executed.
 */
export async function executeToolCalls(
  toolCalls: ChatToolCall[],
  enabledTools: Tool[],
  assistantMessage: MessageAssistant,
  execution: ToolCallsExecution,
): Promise<{ stopped: boolean }> {
  const toolByName = new Map(
    enabledTools.map((tool) => [tool.definition.name, tool]),
  )
  const isSequential = (toolCall: ChatToolCall) =>
    toolByName.get(toolCall.name)?.execution === "sequential"

  for (const toolCall of toolCalls.filter(isSequential)) {
    const entry = createToolEntry(toolCall)

    recordToolEntry(assistantMessage, entry)

    const stopped = await executeToolCall(
      toolCall,
      toolByName.get(toolCall.name),
      entry,
      execution,
    )

    if (stopped) {
      return { stopped: true }
    }
  }

  if (execution.signal.aborted) {
    return { stopped: true }
  }

  const parallelCalls = toolCalls.filter((toolCall) => !isSequential(toolCall))
  const entries = parallelCalls.map(createToolEntry)

  entries.forEach((entry) => {
    recordToolEntry(assistantMessage, entry)
  })

  const outcomes = await Promise.all(
    parallelCalls.map((toolCall, index) =>
      executeToolCall(
        toolCall,
        toolByName.get(toolCall.name),
        entries[index],
        execution,
      ),
    ),
  )

  return { stopped: outcomes.some(Boolean) }
}

function createToolEntry(toolCall: ChatToolCall): MessageAssistantTool {
  return {
    // Guarantee a stable id so the reconstructed conversation history can match
    // the assistant tool call to its tool result message even when a provider
    // omits the tool call id.
    id: toolCall.id || `${toolCall.name}-${crypto.randomUUID()}`,
    args: null,
    name: toolCall.name,
    result: null,
    status: "running",
  }
}

/**
 * Adds the entry to the assistant message unless it is already there. Calls
 * are recorded before they run so clients can show them in progress.
 */
function recordToolEntry(
  assistantMessage: MessageAssistant,
  entry: MessageAssistantTool,
) {
  if (!assistantMessage.tools.includes(entry)) {
    assistantMessage.tools.push(entry)
  }
}

/**
 * Runs a single tool call and stores its arguments and result on `entry`.
 * Returns `true` when the run was stopped before the call finished.
 */
async function executeToolCall(
  toolCall: ChatToolCall,
  tool: Tool | undefined,
  entry: MessageAssistantTool,
  execution: ToolCallsExecution,
): Promise<boolean> {
  let isExecuting = false

  try {
    if (!tool) {
      throw new Error(`Tool \`${toolCall.name}\` is not enabled.`)
    }

    const args = parseCallArguments(toolCall, execution)
    entry.args = args

    const rejection = execution.rejectCall?.(toolCall)

    if (rejection) {
      throw new Error(rejection)
    }

    if (tool.validateArgs) {
      tool.validateArgs(args)
    } else {
      validateToolArguments(tool.inputSchema, args)
    }

    if (execution.requestApproval) {
      const approved = await execution.requestApproval(entry, tool)

      if (!approved) {
        entry.result = deniedToolResult
        entry.status = "denied"
        return false
      }
    }

    entry.status = "running"
    entry.startedAt = Date.now()
    await execution.onToolUpdate?.()

    const request: ToolCallRequest = { args, tool }
    const context: ToolContext = {
      askUser: (question) => execution.askUser(entry, question),
      chatId: execution.chatId,
      messageRunId: execution.messageRunId,
      signal: execution.signal,
      store: execution.store,
    }

    const decision = await execution.policy?.beforeExecute?.(request, context)

    if (decision && !decision.allow) {
      throw new Error(decision.reason)
    }

    if (execution.signal.aborted) {
      throw new MessageRunStoppedError()
    }

    isExecuting = true
    const result = await executeWithTimeout(tool, args, context)
    entry.result = result

    await notifyAfterExecute(execution.policy, request, result, context)
  } catch (error) {
    if (error instanceof MessageRunStoppedError) {
      entry.result ??= isExecuting
        ? interruptedToolResult
        : { error: "The run was stopped.", ok: false }
      entry.status = "failed"
      return true
    }

    entry.result = {
      error: error instanceof Error ? error.message : String(error),
      ok: false,
    }
  }

  finishToolEntry(entry)
  await execution.onToolUpdate?.()

  return false
}

function parseCallArguments(
  toolCall: ChatToolCall,
  execution: ToolCallsExecution,
): Record<string, unknown> {
  try {
    return parseToolArguments(toolCall.arguments)
  } catch (error) {
    if (execution.outputTruncated) {
      throw new Error(
        "The arguments of this call were cut off because your reply reached the output token limit. Make the call again with shorter arguments, e.g. split large content across several calls.",
        { cause: error },
      )
    }

    throw error
  }
}

/**
 * Runs the tool, failing the call when it takes longer than its time limit
 * (see {@link defaultToolTimeoutMs}). The tool's signal is aborted on timeout
 * so tools that honour it stop their work. When the run is stopped the call
 * ends right away, even if the tool ignores the signal.
 */
async function executeWithTimeout(
  tool: Tool,
  args: Record<string, unknown>,
  context: ToolContext,
): Promise<ToolResult> {
  const timeoutMs =
    tool.timeoutMs === undefined ? defaultToolTimeoutMs : tool.timeoutMs

  // Tools that wait for the user end through `askUser` when the run stops.
  if (timeoutMs === null) {
    return await tool.execute(args, context)
  }

  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined

  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      const error = new Error(
        `The tool did not finish within ${Math.round(timeoutMs / 1000)} seconds and was cancelled.`,
      )

      controller.abort(error)
      reject(error)
    }, timeoutMs)
  })

  try {
    return await untilAborted(context.signal, () =>
      Promise.race([
        tool.execute(args, {
          ...context,
          signal: AbortSignal.any([context.signal, controller.signal]),
        }),
        timeout,
      ]),
    )
  } finally {
    clearTimeout(timer)
  }
}

function finishToolEntry(entry: MessageAssistantTool) {
  entry.status = entry.result?.ok === false ? "failed" : "completed"

  if (entry.startedAt !== undefined) {
    entry.durationMs = Date.now() - entry.startedAt
  }
}

async function notifyAfterExecute(
  policy: ToolPolicy | undefined,
  request: ToolCallRequest,
  result: ToolResult,
  context: ToolContext,
) {
  try {
    await policy?.afterExecute?.(request, result, context)
  } catch (error) {
    // The tool already ran; a failing hook must not change its result.
    console.error("Tool policy afterExecute failed:", error)
  }
}
