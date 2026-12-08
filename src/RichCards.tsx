import { t } from "./locale";
import { useState } from "react";
import { Monitor } from "lucide-react";
import type { ChannelMessageView } from "./model";
import { metadata } from "./model";
import {
  projectRichMessage,
  widgetResponseValue,
} from "../vendor/packages/product-core/src/rich-messages";
import {
  parseUserForm,
  formFieldIsSecret,
  type UserForm,
} from "../vendor/packages/contracts/src/user-forms";
import {
  parseExternalDraft,
  type ExternalDraft,
} from "../vendor/packages/contracts/src/external-draft";
import { api, replaceMessage, refresh } from "./store";
import { Button, ErrorBox, Field, useAction } from "./ui";
export function RichCards({
  message,
  onScreen,
}: {
  message: ChannelMessageView;
  onScreen: (id: string) => void;
}) {
  const m = metadata(message),
    projected = projectRichMessage(message),
    a = useAction();
  const [value, setValue] = useState(""),
    [selected, setSelected] = useState<ReadonlySet<string>>(new Set()),
    [fields, setFields] = useState<Record<string, string | boolean>>({});
  let form: UserForm | null = null,
    draft: ExternalDraft | null = null,
    invalid = false;
  try {
    if (m.type === "user-form") form = parseUserForm(m.form);
    if (m.type === "external-draft") draft = parseExternalDraft(m.draft);
  } catch {
    invalid = true;
  }
  const change = (
    fn: () => Promise<{
      message: ChannelMessageView;
    }>,
  ) =>
    a.run(async () => {
      const r = await fn();
      await replaceMessage(r.message);
      setValue("");
      setFields({});
    });
  if (invalid)
    return (
      <ErrorBox
        error={t(
          "Diese R\u00FCckfrage enth\u00E4lt ung\u00FCltige Daten. Bitte den Agenten um eine neue R\u00FCckfrage bitten.",
        )}
      />
    );
  if (!projected && !form && !draft) return null;
  return (
    <div className="rich-actions">
      {projected?.kind === "widget" ? (
        projected.state !== "active" ? (
          <p className="subtle">
            {projected.state === "responded"
              ? `Beantwortet: ${projected.respondedValue}`
              : t("\u00DCbersprungen")}
          </p>
        ) : (
          <>
            <strong>{projected.widget.prompt}</strong>
            {projected.widget.helpText ? (
              <p>{projected.widget.helpText}</p>
            ) : null}
            <div className="choice-buttons">
              {projected.widget.options.map((o, i) =>
                projected.widget.multiSelect ? (
                  <label className="toggle-row" key={i}>
                    <span>
                      {o.label}
                      {o.description ? <small>{o.description}</small> : null}
                    </span>
                    <input
                      type="checkbox"
                      checked={selected.has(o.value ?? o.label)}
                      onChange={(e) => {
                        const next = new Set(selected);
                        if (e.target.checked) next.add(o.value ?? o.label);
                        else next.delete(o.value ?? o.label);
                        setSelected(next);
                      }}
                    />
                  </label>
                ) : (
                  <Button
                    key={i}
                    variant="secondary"
                    busy={a.busy}
                    onClick={() =>
                      void change(() =>
                        api().respondToWidget(message.id, o.value ?? o.label),
                      )
                    }
                  >
                    {o.label}
                  </Button>
                ),
              )}
            </div>
            {projected.widget.allowCustom || projected.widget.multiSelect ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void change(() =>
                    api().respondToWidget(
                      message.id,
                      widgetResponseValue(projected.widget, selected, value),
                    ),
                  );
                }}
              >
                {projected.widget.allowCustom ? (
                  <input
                    aria-label={t("Eigene Antwort")}
                    value={value}
                    maxLength={20000}
                    onChange={(e) => setValue(e.target.value)}
                  />
                ) : null}
                <Button
                  busy={a.busy}
                  disabled={!value.trim() && !selected.size}
                >
                  {t("Antwort senden")}
                </Button>
              </form>
            ) : null}
            <Button
              variant="ghost"
              onClick={() => void change(() => api().dismissWidget(message.id))}
            >
              {t("\u00DCberspringen")}
            </Button>
          </>
        )
      ) : null}
      {projected?.kind === "secret-request" ? (
        projected.provided ? (
          <p className="subtle">{t("Zugangsdaten \u00FCbermittelt.")}</p>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void change(() => api().submitSecret(message.id, value));
            }}
          >
            <Field
              label={projected.request.label}
              hint={projected.request.description}
            >
              <input
                type="password"
                autoComplete="off"
                value={value}
                maxLength={64000}
                onChange={(e) => setValue(e.target.value)}
              />
            </Field>
            <small>
              {t(
                "Geht direkt an deinen OpenTeam-Server. Wird nicht als Chatnachricht gespeichert.",
              )}
            </small>
            <Button busy={a.busy} disabled={!value}>
              {t("Sicher \u00FCbermitteln")}
            </Button>
          </form>
        )
      ) : null}
      {projected?.kind === "computer-handoff" ? (
        <>
          <p>{projected.handoff.reason}</p>
          {["requested", "active"].includes(projected.state) ? (
            <>
              <Button
                variant="secondary"
                onClick={() =>
                  void a.run(async () => {
                    const r = await api().mutateComputerHandoff(
                      message.id,
                      "start",
                    );
                    await replaceMessage(r.message);
                    if (message.senderBotId) onScreen(message.senderBotId);
                  })
                }
              >
                <Monitor size={18} />
                {t("Computer \u00F6ffnen")}
              </Button>
              <div className="actions">
                <Button
                  onClick={() =>
                    void change(() =>
                      api().mutateComputerHandoff(message.id, "complete"),
                    )
                  }
                >
                  {t("Erledigt")}
                </Button>
                <Button
                  variant="ghost"
                  onClick={() =>
                    void change(() =>
                      api().mutateComputerHandoff(message.id, "skip"),
                    )
                  }
                >
                  {t("\u00DCberspringen")}
                </Button>
              </div>
            </>
          ) : (
            <small>{t("\u00DCbernahme beendet.")}</small>
          )}
        </>
      ) : null}
      {projected?.kind === "cloud-agent" ? (
        <>
          <strong>{projected.agent.name}</strong>
          <p>{projected.agent.description}</p>
          <Button
            variant="secondary"
            busy={a.busy}
            onClick={() =>
              void a.run(async () => {
                const r = await api().mutateSharedTemplate(
                  message.id,
                  "import",
                );
                await replaceMessage(r.message);
                await refresh();
              })
            }
          >
            {t("Agentenvorlage \u00FCbernehmen")}
          </Button>
        </>
      ) : null}
      {form ? (
        m.cardState && m.cardState !== "pending" ? (
          <p className="subtle">
            {t("Formularstatus:") + " "}
            {String(m.cardState)}
          </p>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void change(() => api().submitUserForm(message.id, fields));
            }}
          >
            <strong>{form.title}</strong>
            <p>{form.instruction}</p>
            {form.domain ? (
              <small>
                {t("Zielseite:") + " "}
                {form.domain}
              </small>
            ) : null}
            {form.fields.map((f) => (
              <Field key={f.id} label={f.label}>
                {f.type === "checkbox" ? (
                  <input
                    type="checkbox"
                    required={f.required}
                    checked={Boolean(fields[f.id])}
                    onChange={(e) =>
                      setFields({ ...fields, [f.id]: e.target.checked })
                    }
                  />
                ) : f.type === "select" ? (
                  <select
                    required={f.required}
                    value={String(fields[f.id] ?? "")}
                    onChange={(e) =>
                      setFields({ ...fields, [f.id]: e.target.value })
                    }
                  >
                    <option value="">{t("Bitte w\u00E4hlen")}</option>
                    {f.options?.map((o) => (
                      <option value={o.value} key={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                ) : f.type === "textarea" ? (
                  <textarea
                    required={f.required}
                    value={String(fields[f.id] ?? "")}
                    onChange={(e) =>
                      setFields({ ...fields, [f.id]: e.target.value })
                    }
                  />
                ) : (
                  <input
                    required={f.required}
                    autoComplete="off"
                    type={formFieldIsSecret(f) ? "password" : f.type}
                    placeholder={f.placeholder}
                    value={String(fields[f.id] ?? "")}
                    onChange={(e) =>
                      setFields({ ...fields, [f.id]: e.target.value })
                    }
                  />
                )}
              </Field>
            ))}
            {form.submitAfterFill ? (
              <p className="subtle">
                {t(
                  "Nach dem Ausf\u00FCllen wird das Formular auf der Zielseite abgesendet.",
                )}
              </p>
            ) : null}
            <Button busy={a.busy}>{t("Formular \u00FCbermitteln")}</Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() =>
                void change(() => api().dismissUserForm(message.id))
              }
            >
              {t("\u00DCberspringen")}
            </Button>
          </form>
        )
      ) : null}
      {draft ? (
        <>
          <strong>{t("Nachricht zur Freigabe")}</strong>
          <dl className="draft-review">
            <dt>{t("Dienst")}</dt>
            <dd>
              {draft.platform} · {draft.providerIdentifier}
            </dd>
            {draft.from ? (
              <>
                <dt>{t("Von")}</dt>
                <dd>{draft.from}</dd>
              </>
            ) : null}
            <dt>{t("An")}</dt>
            <dd>{draft.to?.join(", ") || draft.target || draft.channelId}</dd>
            {draft.cc?.length ? (
              <>
                <dt>CC</dt>
                <dd>{draft.cc.join(", ")}</dd>
              </>
            ) : null}
            {draft.subject ? (
              <>
                <dt>{t("Betreff")}</dt>
                <dd>{draft.subject}</dd>
              </>
            ) : null}
          </dl>
          <pre className="draft-body">{draft.body}</pre>
          {draft.attachments?.length ? (
            <p>
              {t("Anh\u00E4nge:") + " "}
              {draft.attachments.join(", ")}
            </p>
          ) : null}
          {["sent", "cancelled", "dismissed", "sending"].includes(
            String(m.draftState ?? m.state ?? m.cardState),
          ) ? (
            <p className="subtle">
              Status: {String(m.draftState ?? m.state ?? m.cardState)}
            </p>
          ) : (
            <div className="actions">
              <Button
                busy={a.busy}
                onClick={() =>
                  void change(() =>
                    api().mutateExternalDraft(message.id, "send"),
                  )
                }
              >
                {t("Senden freigeben")}
              </Button>
              <Button
                variant="secondary"
                onClick={() =>
                  void change(() =>
                    api().mutateExternalDraft(message.id, "cancel"),
                  )
                }
              >
                {t("Verwerfen")}
              </Button>
              <Button
                variant="ghost"
                onClick={() =>
                  void change(() =>
                    api().mutateExternalDraft(message.id, "refresh"),
                  )
                }
              >
                {t("Pr\u00FCfen")}
              </Button>
            </div>
          )}
        </>
      ) : null}
      <ErrorBox error={a.error} />
    </div>
  );
}
