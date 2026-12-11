import { useState } from "react";
import { LockKeyhole, StickyNote } from "lucide-react";
import { t } from "./locale";
import { setPersonalRemark, useApp } from "./store";
import { Button, ErrorBox, Field, Sheet, useAction } from "./ui";

export function PersonalName({
  name,
  channelId,
}: {
  name: string;
  channelId: string;
}) {
  const remark = useApp().personalView.remarks?.[channelId];
  return (
    <span className="personal-name">
      {name}
      {remark ? (
        <span className="personal-remark">
          {" "}
          (<bdi>{remark}</bdi>)
        </span>
      ) : null}
    </span>
  );
}

export function RemarkAction({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="ghost" onClick={onClick}>
      <StickyNote size={19} />
      {t("Persönliche Bemerkung")}
    </Button>
  );
}

export function PersonalRemarkEditor({
  channelId,
  name,
  onClose,
}: {
  channelId: string;
  name: string;
  onClose: () => void;
}) {
  const saved = useApp().personalView.remarks?.[channelId] ?? "";
  const [value, setValue] = useState(saved);
  const action = useAction();
  const save = (next: string) =>
    void action.run(async () => {
      await setPersonalRemark(channelId, next);
      onClose();
    });
  return (
    <Sheet
      title={t("Persönliche Bemerkung")}
      className="personal-remark-sheet"
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save(value);
        }}
      >
        <p className="personal-remark-privacy">
          <LockKeyhole size={18} aria-hidden="true" />
          <span>
            {t(
              "Nur für dich auf diesem Gerät. Nicht für den Agenten sichtbar.",
            )}
          </span>
        </p>
        <Field label={t("Bemerkung zu {name}", { name })}>
          <input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            maxLength={100}
            placeholder={t("z. B. E-Mails")}
            autoFocus
            disabled={action.busy}
          />
        </Field>
        <ErrorBox error={action.error} />
        <div className="personal-remark-actions">
          {saved ? (
            <Button
              type="button"
              variant="secondary"
              disabled={action.busy}
              onClick={() => save("")}
            >
              {t("Bemerkung entfernen")}
            </Button>
          ) : null}
          <Button type="submit" busy={action.busy}>
            {t("Speichern")}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
