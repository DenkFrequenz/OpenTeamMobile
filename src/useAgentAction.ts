import type { BotView } from "./model";
import { t } from "./locale";
import { getState, toast, useApp } from "./store";

const hasAgent = (bots: readonly Pick<BotView, "status">[] = []) =>
  bots.some((bot) => bot.status !== "archived");

/** Keep unavailable actions grey and disabled, while a tap explains why. */
export function useAgentAction() {
  const state = useApp();
  return (onAllowed: () => void) => ({
    "aria-disabled": !hasAgent(state.bootstrap?.bots),
    onClick: () => {
      if (!hasAgent(getState().bootstrap?.bots)) {
        toast(t("Bitte erst einen Agenten erstellen."), "info");
        return;
      }
      onAllowed();
    },
  });
}
