import { t } from "./locale";
import {
  MessageSquare,
  Users,
  Monitor,
  Clock3,
  Brain,
  Paperclip,
  Plug,
  ArrowUpRight,
  ChevronDown,
  ShieldCheck,
} from "lucide-react";
import { SettingsPage, Button } from "./ui";
export function Guide({
  onClose,
  onTry,
}: {
  onClose: () => void;
  onTry?: (text: string) => void;
}) {
  return (
    <SettingsPage
      contained={false}
      className="guide-page"
      title={t("So funktioniert dein Team")}
      onClose={onClose}
    >
      <div className="guide-intro">
        <span className="overline">{t("DEIN TEAM. DEINE AUFTR\u00C4GE.")}</span>
        <h2>
          {t("Du gibst das Ziel vor.")}
          <br />
          <em>{t("Agenten erledigen die Schritte.")}</em>
        </h2>
        <p>
          {t(
            "OpenTeam verbindet pers\u00F6nliche KI-Agenten, ihre Werkzeuge und einen Computer auf deinem Server. Diese App ist dein Zugang dazu.",
          )}
        </p>
      </div>
      <div className="guide-steps">
        <h3>{t("Dein erster Auftrag")}</h3>
        {[
          [
            t("Agent w\u00E4hlen"),
            t(
              "\u00D6ffne unter Team den Chat eines Agenten. Seine Rolle beschreibt, wobei er dir helfen soll.",
            ),
          ],
          [
            t("Ziel beschreiben"),
            t(
              "Sage, welches Ergebnis du brauchst. Erg\u00E4nze Quellen, Dateien, Grenzen und das gew\u00FCnschte Format.",
            ),
          ],
          [
            t("Arbeit verfolgen"),
            t(
              "Im Chat siehst du Antworten, R\u00FCckfragen und Aktivit\u00E4ten. \u00DCber Computer kannst du auf den Server-Desktop schauen oder ihn selbst bedienen.",
            ),
          ],
          [
            t("Ergebnis pr\u00FCfen"),
            t(
              "Lies die Antwort, \u00F6ffne angeh\u00E4ngte Dateien und gib R\u00FCckmeldung. Auch ein Agent kann Fehler machen; wichtige Angaben solltest du pr\u00FCfen.",
            ),
          ],
        ].map(([title, text], i) => (
          <div className="guide-step" key={title}>
            <b>{i + 1}</b>
            <div>
              <h4>{title}</h4>
              <p>{text}</p>
            </div>
          </div>
        ))}
      </div>
      <h3 className="guide-heading">
        {t("Was du mit OpenTeam machen kannst")}
      </h3>
      <div className="guide-topics">
        {[
          {
            icon: <MessageSquare />,
            title: t("Mit einem Agenten arbeiten"),
            text: t(
              "Jeder Agent hat einen eigenen Chat und eine feste Rolle. Schreibe ihm eine Aufgabe oder nutze das Mikrofon. Er kann mit eingerichteten Werkzeugen recherchieren, rechnen, Dateien bearbeiten oder auf dem Server programmieren. Welche Aufgaben gelingen, h\u00E4ngt auch vom verwendeten Modell ab.",
            ),
          },
          {
            icon: <Users />,
            title: t("Mehrere Agenten zusammenbringen"),
            text: t(
              "Eine Gruppe verbindet bis zu sechs Agenten in einem gemeinsamen Chat. Du kannst zum Beispiel Recherche und Textarbeit auf verschiedene Rollen verteilen. Ihre Einzelchats bleiben zus\u00E4tzlich erreichbar. Mehrere Agenten k\u00F6nnen zus\u00E4tzliche Modellanfragen und damit Kosten verursachen.",
            ),
          },
          {
            icon: <Monitor />,
            title: t("Den Computer ansehen und \u00FCbernehmen"),
            text: t(
              "\u00DCber Computer \u00F6ffnest du den zugeh\u00F6rigen Server-Desktop. Dort kannst du die Arbeit im Browser oder in Anwendungen verfolgen. Mit \u00DCbernehmen erh\u00E4ltst du die Bedienung; gib sie anschlie\u00DFend an den Agenten zur\u00FCck. Das ist der Computer auf deinem Server, nicht der Bildschirm deines Handys.",
            ),
          },
          {
            icon: <Brain />,
            title: t("Rollen, Wissen und Skills"),
            text: t(
              "Die Rolle legst du im Agentenprofil fest. Im Chat kannst du Informationen erg\u00E4nzen, die der Agent sich merken soll. Unter Wissen pr\u00FCfst und entfernst du gespeicherte Erinnerungen. Skills sind deine wiederverwendbaren Arbeitsanweisungen; du verwaltest sie in Einstellungen \u2192 Eigene Skills. Die Nutzung des Tresors geh\u00F6rt zu den eingebauten Funktionen.",
            ),
          },
          {
            icon: <Paperclip />,
            title: t("Mit Dateien und Sprache arbeiten"),
            text: t(
              "Die B\u00FCroklammer h\u00E4ngt Fotos und Dateien an. Im Chat-Men\u00FC findest du die Dateiablage. Das Mikrofon wandelt Sprache mit dem eingerichteten Sprachdienst in Text um, den du vor dem Senden bearbeiten kannst. Ob ein bestimmter Dateiinhalt gelesen werden kann, h\u00E4ngt von Modell und Werkzeugen ab.",
            ),
          },
          {
            icon: <Clock3 />,
            title: t("Aufgaben wiederholen lassen"),
            text: t(
              "Unter Aufgaben siehst du laufende Arbeit und legst Routinen mit Uhrzeit und Zeitzone an. Eine Routine kann etwa jeden Morgen eine Recherche starten. Dort kannst du sie auch pausieren, sofort ausf\u00FChren und ihren Verlauf ansehen. Der Server muss daf\u00FCr laufen; f\u00FCr Hinweise auf dem Handy aktiviere Benachrichtigungen.",
            ),
          },
          {
            icon: <Plug />,
            title: t("Recherche und weitere Dienste anbinden"),
            text: t(
              "In Einstellungen \u2192 APIs & Verbindungen richtest du Suche, Sprache und eigene HTTP-APIs ein. Unter MCP & Konnektoren verbindest du zus\u00E4tzliche Werkzeuge, etwa einen Kalender. Zugangsdaten und Zahlungskarten geh\u00F6ren in den gemeinsamen Tresor. Modellanbieter und Ersatzmodelle verwaltest du unter Modell & Anbieter. Ein Katalogeintrag wird erst durch die Einrichtung aktiv.",
            ),
          },
          {
            icon: <ShieldCheck />,
            title: t("Wo deine Daten verarbeitet werden"),
            text: t(
              "Die App verbindet sich verschl\u00FCsselt \u00FCber HTTPS mit deinem Server. Chats und Agenten werden dort verwaltet. F\u00FCr Antworten gehen die n\u00F6tigen Inhalte an den eingestellten Modellanbieter oder ein von dir freigegebenes Ersatzmodell. Verbundene Such-, Sprach- oder andere Dienste erhalten die Daten, die f\u00FCr ihren jeweiligen Aufruf n\u00F6tig sind.",
            ),
          },
        ].map((topic) => (
          <details key={topic.title}>
            <summary>
              {topic.icon}
              <span>{topic.title}</span>
              <ChevronDown size={17} />
            </summary>
            <p>{topic.text}</p>
          </details>
        ))}
      </div>
      <section className="guide-example">
        <span className="overline">{t("EIN GUTER ANFANG")}</span>
        <h3>{t("Ein konkretes Ziel hilft.")}</h3>
        <p>
          {t(
            "\u201EVergleiche drei geeignete Angebote f\u00FCr \u2026 Nenne Preise, Vor- und Nachteile und verlinke die Quellen. Frage nach, wenn dir Angaben fehlen.\u201C",
          )}
        </p>
        {onTry ? (
          <Button
            variant="secondary"
            onClick={() =>
              onTry(
                t(
                  "Vergleiche drei geeignete Angebote f\u00FCr \u2026 Nenne Preise, Vor- und Nachteile und verlinke die Quellen. Frage nach, wenn dir Angaben fehlen.",
                ),
              )
            }
          >
            {t("Als Vorlage verwenden")}
            <ArrowUpRight size={17} />
          </Button>
        ) : null}
      </section>
    </SettingsPage>
  );
}
