import { useEffect, useState } from "react";
import { Check, Globe } from "lucide-react";
import { request, toast } from "./store";
import { secureWrite } from "./platform";
import { setLanguage, t, useLanguage, type Language } from "./locale";
import { ErrorBox, SettingsPage, useAction } from "./ui";

export type ReplyPreferences = { language: Language; revision: number };
export async function syncReplyLanguage() {
  const saved = await request<ReplyPreferences>("/api/v0/reply-preferences");
  if (saved.language !== "de" && saved.language !== "en")
    throw new Error("Ungültige Sprache vom Server.");
  await secureWrite("language", saved.language);
  setLanguage(saved.language);
  return saved;
}

export function LanguageSettings({ onClose }: { onClose: () => void }) {
  const language = useLanguage(),
    a = useAction();
  const [saved, setSaved] = useState<ReplyPreferences | null>(null);
  useEffect(() => {
    void a.run(async () => setSaved(await syncReplyLanguage()));
  }, []);
  return (
    <SettingsPage
      title={t("Sprache")}
      help={{
        label: t("Hilfe"),
        content: (
          <>
            <p>
              {t(
                "Gilt für die gesamte App und die Antworten deines Teams, einschließlich neuer Begrüßungen und Routinen.",
              )}
            </p>
            <p className="subtle">
              {t(
                "Bisherige Nachrichten und deine eigenen Texte bleiben unverändert.",
              )}
            </p>
          </>
        ),
      }}
      onClose={onClose}
      className="language-settings"
    >
      <div
        className="language-options"
        role="radiogroup"
        aria-label={t("Sprache auswählen")}
      >
        {(
          [
            ["de", "Deutsch"],
            ["en", "English"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            role="radio"
            aria-checked={language === id}
            disabled={a.busy || !saved}
            onClick={() =>
              void a.run(async () => {
                if (id === language) return;
                const result = await request<ReplyPreferences>(
                  "/api/v0/reply-preferences",
                  {
                    method: "PATCH",
                    body: JSON.stringify({
                      language: id,
                      expectedRevision: saved!.revision,
                    }),
                  },
                );
                if (result.language !== id)
                  throw new Error("Die Sprache wurde nicht übernommen.");
                setSaved(await syncReplyLanguage());
                toast(t("Sprache auf dem Server gespeichert."));
              })
            }
          >
            <Globe size={20} />
            <span lang={id}>{label}</span>
            {language === id ? <Check size={19} /> : null}
          </button>
        ))}
      </div>

      <ErrorBox error={a.error} />
    </SettingsPage>
  );
}
