import { t } from "./locale";
import { useEffect, useState } from "react";
import type {
  TranscriptionSettingsInput,
  TranscriptionSettingsView,
} from "@openteam/contracts";
import { api, toast } from "./store";
import { Button, Confirm, ErrorBox, Field, Sheet, useAction } from "./ui";
export function VoiceSettings({
  onClose,
  provider,
}: {
  onClose: () => void;
  provider?: TranscriptionSettingsInput["provider"];
}) {
  const [remove, setRemove] = useState(false);
  const [form, setForm] = useState<TranscriptionSettingsInput>({
      enabled: false,
      provider: "deepgram",
      baseUrl: "https://api.eu.deepgram.com",
      model: "nova-3",
      language: "de",
    }),
    [saved, setSaved] = useState<TranscriptionSettingsView | null>(null),
    [key, setKey] = useState("");
  const a = useAction();
  useEffect(() => {
    void a.run(async () => {
      const d = await api().transcriptionSettings();
      setSaved(d);
      setForm(
        !provider || d.provider === provider
          ? d
          : {
              enabled: true,
              provider,
              baseUrl:
                provider === "deepgram"
                  ? "https://api.eu.deepgram.com"
                  : provider === "openai"
                    ? "https://api.openai.com/v1"
                    : "",
              model:
                provider === "deepgram"
                  ? "nova-3"
                  : provider === "openai"
                    ? "whisper-1"
                    : "",
              language: "de",
            },
      );
    });
  }, []);
  const sameEndpoint =
    saved?.provider === form.provider &&
    saved.baseUrl.replace(/\/+$/, "") ===
      form.baseUrl.trim().replace(/\/+$/, "");
  const hasSavedKey = sameEndpoint && saved?.hasApiKey;
  return (
    <Sheet
      title={
        provider === "deepgram"
          ? "Deepgram"
          : provider === "openai"
            ? t("OpenAI \u00B7 Sprache")
            : provider
              ? t("Eigener Sprachdienst")
              : t("Spracheingabe")
      }
      onClose={onClose}
      help={{
        label: t("Hilfe"),
        content: (
          <>
            <p className="subtle">
              {t(
                "Sprachaufnahmen gehen \u00FCber deinen Server an den hier eingestellten Dienst. F\u00FCr vollst\u00E4ndig lokale Erkennung tr\u00E4gst du deinen eigenen Transkriptionsserver ein.",
              )}
            </p>
          </>
        ),
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void a.run(async () => {
            setSaved(
              await api().updateTranscriptionSettings({
                ...form,
                ...(key.trim()
                  ? { apiKey: key.trim() }
                  : !sameEndpoint
                    ? { apiKey: null }
                    : {}),
              }),
            );
            setKey("");
            toast(t("Spracheinstellungen gespeichert."));
          });
        }}
      >
        <label className="toggle-row">
          <span>{t("Spracherkennung aktivieren")}</span>
          <input
            type="checkbox"
            checked={form.enabled}
            onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
          />
        </label>
        {!provider ? (
          <Field label={t("Sprachdienst")}>
            <select
              value={form.provider}
              onChange={(e) => {
                const provider = e.target.value as typeof form.provider;
                setKey("");
                setForm({
                  ...form,
                  provider,
                  baseUrl:
                    provider === "openai"
                      ? "https://api.openai.com/v1"
                      : provider === "deepgram"
                        ? "https://api.eu.deepgram.com"
                        : "",
                  model:
                    provider === "openai"
                      ? "whisper-1"
                      : provider === "deepgram"
                        ? "nova-3"
                        : "",
                });
              }}
            >
              <option value="deepgram">Deepgram</option>
              <option value="openai">OpenAI</option>
              <option value="openai-compatible">
                {t("Eigener kompatibler Dienst")}
              </option>
            </select>
          </Field>
        ) : null}
        <Field label={t("API-Adresse")}>
          <input
            type="url"
            required
            value={form.baseUrl}
            onChange={(e) => setForm({ ...form, baseUrl: e.target.value })}
          />
        </Field>
        <Field label={t("Sprachmodell")}>
          <input
            required
            value={form.model}
            onChange={(e) => setForm({ ...form, model: e.target.value })}
          />
        </Field>
        <Field label={t("Sprache")}>
          <input
            value={form.language}
            placeholder="de"
            onChange={(e) => setForm({ ...form, language: e.target.value })}
          />
        </Field>
        <Field
          label={t("API-Schl\u00FCssel")}
          hint={
            hasSavedKey
              ? t(
                  "Ein Schl\u00FCssel ist hinterlegt. Leer lassen, um ihn zu behalten.",
                )
              : t(
                  "Schl\u00FCssel f\u00FCr diesen Dienst eingeben. Ein Anbieterwechsel \u00FCbernimmt den bisherigen Schl\u00FCssel nicht.",
                )
          }
        >
          <input
            type="password"
            autoComplete="off"
            value={key}
            onChange={(e) => setKey(e.target.value)}
          />
        </Field>

        <ErrorBox error={a.error} />
        <div className="actions">
          <Button
            busy={a.busy}
            disabled={
              form.enabled &&
              form.provider !== "openai-compatible" &&
              !hasSavedKey &&
              !key.trim()
            }
          >
            {t("Speichern")}
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() =>
              void a.run(async () => {
                const r = await api().checkTranscription();
                if (r.level === "fail") throw new Error(r.detail);
                toast(r.detail);
              })
            }
          >
            {t("Pr\u00FCfen")}
          </Button>
        </div>
      </form>
      {hasSavedKey ? (
        <Button variant="danger" onClick={() => setRemove(true)}>
          {t("Schl\u00FCssel entfernen")}
        </Button>
      ) : null}
      {remove ? (
        <Confirm
          title={t("Sprachdienst trennen?")}
          confirmLabel={t("Schl\u00FCssel entfernen")}
          onCancel={() => setRemove(false)}
          onConfirm={async () => {
            const next = await api().updateTranscriptionSettings({
              ...form,
              enabled: false,
              apiKey: null,
            });
            setSaved(next);
            setForm(next);
            setKey("");
            setRemove(false);
            toast(t("Sprachdienst getrennt und Schl\u00FCssel entfernt."));
          }}
        >
          {t(
            "Die Spracherkennung dieses Dienstes wird ausgeschaltet und der gespeicherte Schl\u00FCssel entfernt.",
          )}
        </Confirm>
      ) : null}
    </Sheet>
  );
}
