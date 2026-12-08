import { pluginText } from "./locale";
import { t } from "./locale";
import { useState, useEffect } from "react";
import type {
  InferenceProviderAuthSessionView,
  ServerSettingsView,
} from "@openteam/contracts";
import { api } from "./store";
import { openLink } from "./platform";
import { Badge, Button, ErrorBox, Field, Sheet, useAction } from "./ui";
import { ExternalLink } from "lucide-react";
export function ProviderAuth({
  provider,
  onClose,
  onDone,
}: {
  provider: ServerSettingsView["providers"][number];
  onClose: () => void;
  onDone: () => void;
}) {
  const [session, setSession] =
      useState<InferenceProviderAuthSessionView | null>(null),
    [value, setValue] = useState("");
  const a = useAction();
  useEffect(() => {
    if (!session || !["running", "waiting"].includes(session.status)) return;
    const timer = setInterval(() => {
      void api()
        .inferenceProviderAuthSession(session.id)
        .then((s) => {
          setSession(s);
          if (s.status === "connected") onDone();
        })
        .catch(() => {});
    }, 2500);
    return () => clearInterval(timer);
  }, [session?.id, session?.status]);
  return (
    <Sheet
      title={t("{n0} verbinden", { n0: provider.name })}
      help={{
        label: t("Hilfe"),
        content: (
          <p>
            {t(
              "Die Anmeldung wird von deinem OpenTeam-Server verwaltet. Das Modell l\u00E4uft beim gew\u00E4hlten Anbieter oder deinem eigenen Modellserver.",
            )}
          </p>
        ),
      }}
      onClose={onClose}
    >
      <ErrorBox error={a.error ?? session?.error} />
      {!session ? (
        <div className="stack">
          {provider.authMethods.map((m) => (
            <Button
              variant="secondary"
              key={m.type}
              busy={a.busy}
              onClick={() =>
                void a.run(async () =>
                  setSession(
                    await api().startInferenceProviderAuth(provider.id, m.type),
                  ),
                )
              }
            >
              {pluginText(m.label)}
            </Button>
          ))}
        </div>
      ) : (
        <>
          <Badge tone={session.status === "connected" ? "good" : "neutral"}>
            {session.status === "connected"
              ? t("Verbunden")
              : session.status === "failed"
                ? t("Anmeldung fehlgeschlagen")
                : t("Anmeldung l\u00E4uft")}
          </Badge>
          {session.authorizationUrl ? (
            <Button
              variant="secondary"
              onClick={() => void openLink(session.authorizationUrl!)}
            >
              <ExternalLink size={17} />
              {t("Anmeldung im Browser \u00F6ffnen")}
            </Button>
          ) : null}
          {session.deviceCode ? (
            <div className="device-code">
              <strong>{session.deviceCode.userCode}</strong>
              <Button
                onClick={() =>
                  void openLink(session.deviceCode!.verificationUri)
                }
              >
                {t("Best\u00E4tigungsseite \u00F6ffnen")}
              </Button>
            </div>
          ) : null}
          {session.prompt ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void a.run(async () => {
                  setSession(
                    await api().respondToInferenceProviderAuth(
                      session.id,
                      session.prompt!.id,
                      value,
                    ),
                  );
                  setValue("");
                });
              }}
            >
              <Field label={pluginText(session.prompt.message)}>
                {session.prompt.type === "select" ? (
                  <select
                    required
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                  >
                    <option value="">{t("Bitte w\u00E4hlen")}</option>
                    {session.prompt.options?.map((o) => (
                      <option value={o.id} key={o.id}>
                        {pluginText(o.label)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    required
                    type={
                      session.prompt.type === "secret" ? "password" : "text"
                    }
                    autoComplete="off"
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                    placeholder={
                      session.prompt.placeholder
                        ? pluginText(session.prompt.placeholder)
                        : undefined
                    }
                  />
                )}
              </Field>
              <Button busy={a.busy}>{t("Weiter")}</Button>
            </form>
          ) : null}
          {session.messages.map((m, i) => (
            <p key={i} className="subtle">
              {pluginText(m)}
            </p>
          ))}
          {session.status === "connected" ? (
            <Button
              onClick={() => {
                onDone();
                onClose();
              }}
            >
              {t("Fertig")}
            </Button>
          ) : (
            <Button
              variant="ghost"
              onClick={() =>
                void a.run(async () => {
                  await api().cancelInferenceProviderAuth(session.id);
                  onClose();
                })
              }
            >
              {t("Anmeldung abbrechen")}
            </Button>
          )}
        </>
      )}
    </Sheet>
  );
}
