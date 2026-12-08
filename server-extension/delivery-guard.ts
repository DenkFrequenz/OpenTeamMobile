import type { ActiveTurn } from './types';

// Progress messages do not discharge a later final reply. Ask the agent to use
// its normal delivery tool; never copy raw reasoning into the user chat.
export function owesUndeliveredFinal(active: ActiveTurn) {
  return active.sentMessageCount > 0 && !active.endTurnRequested && !active.stopped &&
    !active.pluginAbortController?.signal.aborted && active.lastStopReason === 'stop' &&
    active.assistantOrdinal > (active.lastDeliveredAssistantOrdinal ?? 0);
}

export const FINAL_DELIVERY_NUDGE = 'Your task ended without delivering the completed result to the user chat. An empty final model turn and earlier progress updates do not deliver the result. Use the existing tool results and SendToUser with type text and end_turn true to deliver your result, or the appropriate user-facing tool to ask a necessary question. Do not repeat completed tool work. If work is running in the background, deliver its current status instead. Do not expose hidden reasoning.';
