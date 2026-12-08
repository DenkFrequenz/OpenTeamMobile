import { t } from "./locale";
import type { ChannelMessageView } from "./model";
import { Confirm } from "./ui";
import { friendlyError } from "./platform";
import {
  clearAllHistoriesForMe,
  clearHistoryForMe,
  deleteAgentForMe,
  deleteChatForMe,
  deleteMessageForMe,
  toast,
} from "./store";
export type DeletionTarget =
  | {
      kind: "message";
      message: ChannelMessageView;
    }
  | {
      kind: "chat" | "history" | "agent";
      id: string;
      name: string;
    }
  | {
      kind: "all";
    };
export function DeletionDialog({
  target,
  onClose,
}: {
  target: DeletionTarget;
  onClose: () => void;
}) {
  const title =
    target.kind === "message"
      ? t("Nachricht f\u00FCr mich l\u00F6schen?")
      : target.kind === "history"
        ? t("Chatverlauf f\u00FCr mich l\u00F6schen?")
        : target.kind === "chat"
          ? t("Chat f\u00FCr mich l\u00F6schen?")
          : target.kind === "agent"
            ? t("Agent l\u00F6schen?")
            : t("Alle Chatverl\u00E4ufe f\u00FCr mich l\u00F6schen?");
  const description =
    target.kind === "message"
      ? t(
          "Diese Nachricht verschwindet aus deinem Chat, der Suche und der Dateiansicht auf diesem Ger\u00E4t.",
        )
      : target.kind === "history"
        ? t(
            "Der bisherige Verlauf von \u201E{n0}\u201C wird auf diesem Ger\u00E4t gel\u00F6scht. Der Chat bleibt f\u00FCr neue Nachrichten ge\u00F6ffnet. Nicht gesendete Entw\u00FCrfe werden ebenfalls entfernt.",
            { n0: target.name },
          )
        : target.kind === "chat"
          ? t(
              "\u201E{n0}\u201C und der bisherige Verlauf verschwinden aus deiner Chat\u00FCbersicht auf diesem Ger\u00E4t. Du kannst den Chat \u00FCber dein Team wieder \u00F6ffnen; der bisherige Verlauf bleibt ausgeblendet. Entw\u00FCrfe werden entfernt.",
              { n0: target.name },
            )
          : target.kind === "agent"
            ? t(
                "\u201E{n0}\u201C wird vom Server deaktiviert und aus deinem Team entfernt. Laufende Aufgaben, Unteragenten und seine Routinen werden beendet. Sein pers\u00F6nlicher Chat verschwindet ebenfalls. Du kannst danach einen neuen Agenten anlegen.",
                { n0: target.name },
              )
            : t(
                "Alle bisherigen Chatverl\u00E4ufe, einschlie\u00DFlich ausgeblendeter Chats, sowie ihre Entw\u00FCrfe werden auf diesem Ger\u00E4t gel\u00F6scht. Die Chat\u00FCbersicht wird geleert. Deine Agenten bleiben bestehen.",
              );
  return (
    <Confirm
      title={title}
      confirmLabel={
        target.kind === "agent"
          ? t("Agent l\u00F6schen")
          : t("F\u00FCr mich l\u00F6schen")
      }
      onCancel={onClose}
      onConfirm={async () => {
        try {
          if (target.kind === "message")
            await deleteMessageForMe(target.message);
          else if (target.kind === "history")
            await clearHistoryForMe(target.id);
          else if (target.kind === "chat") await deleteChatForMe(target.id);
          else if (target.kind === "agent") await deleteAgentForMe(target.id);
          else await clearAllHistoriesForMe();
          onClose();
          toast(
            target.kind === "agent"
              ? t("Agent deaktiviert und aus deinem Team entfernt.")
              : t("F\u00FCr dich auf diesem Ger\u00E4t gel\u00F6scht."),
          );
        } catch (error) {
          throw new Error(
            t("L\u00F6schen nicht abgeschlossen.") +
              " " +
              friendlyError(error).replace(
                t("Deine Nachricht bleibt gespeichert."),
                "",
              ),
          );
        }
      }}
    >
      {description}
      <br />
      <br />
      {target.kind === "agent"
        ? t(
            "Der Server kann historische Daten weiterhin aufbewahren. Dies ist keine vollst\u00E4ndige L\u00F6schung aller Serverdaten.",
          )
        : t(
            "Serverdaten und das Ged\u00E4chtnis der Agenten bleiben erhalten. Diese L\u00F6schung gilt f\u00FCr deine App-Ansicht und bleibt bei Neustarts und App-Updates bestehen.",
          )}
    </Confirm>
  );
}
