import { LockKeyhole, Server, ShieldCheck, Trash2 } from "lucide-react";
import { t } from "./locale";
import { Button, SettingsPage } from "./ui";

export function PrivacySettings({
  onClose,
  onClearChats,
}: {
  onClose: () => void;
  onClearChats: () => void;
}) {
  const facts = [
    {
      icon: Server,
      title: t("Dein Server"),
      text: t(
        "Dein Team verarbeitet Aufträge auf deinem Server und mit den von dir eingerichteten Modellen und Diensten.",
      ),
    },
    {
      icon: LockKeyhole,
      title: t("Auf deinem Gerät"),
      text: t(
        "Die Android-App speichert Anmeldung und lokale Chatdaten mit einem gerätegebundenen Schlüssel verschlüsselt.",
      ),
    },
    {
      icon: ShieldCheck,
      title: t("Werbung & Analyse"),
      text: t("Die App enthält keine Werbung und keine Analyse-SDKs."),
    },
  ];
  return (
    <SettingsPage
      contained={false}
      title={t("Daten & Datenschutz")}
      className="privacy-settings"
      onClose={onClose}
    >
      <ul className="privacy-facts" aria-label={t("Datenschutzhinweise")}>
        {facts.map(({ icon: Icon, title, text }) => (
          <li key={title}>
            <span className="privacy-fact-icon" aria-hidden="true">
              <Icon size={20} />
            </span>
            <div>
              <h3>{title}</h3>
              <p>{text}</p>
            </div>
          </li>
        ))}
      </ul>
      <section
        className="privacy-local-data"
        aria-labelledby="privacy-local-title"
      >
        <h3 id="privacy-local-title">{t("Lokale Chatverläufe")}</h3>
        <p id="privacy-clear-description">
          {t(
            "Entfernt bisherige Chats und Entwürfe aus deiner App-Ansicht auf diesem Gerät. Die Agenten und ihre Daten auf dem Server bleiben erhalten.",
          )}
        </p>
        <Button
          variant="danger"
          aria-describedby="privacy-clear-description"
          onClick={onClearChats}
        >
          <Trash2 size={18} aria-hidden="true" />
          {t("Alle Chatverläufe löschen")}
        </Button>
      </section>
    </SettingsPage>
  );
}
