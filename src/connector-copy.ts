import { t } from "./locale";
const descriptions: Record<string, string> = {
  get "1Password"() {
    return t(
      "Agenten verwenden Anmeldedaten und Einmalcodes aus den von dir ausgew\u00E4hlten 1Password-Tresoren.",
    );
  },
  get Email() {
    return t(
      "Postfach \u00FCber IMAP und SMTP verbinden: E-Mails und Anh\u00E4nge lesen, gepr\u00FCfte Antworten senden und bei neuen Nachrichten Routinen starten.",
    );
  },
  get GitHub() {
    return t(
      "Repositories durchsuchen, Code lesen sowie Issues und Pull Requests bearbeiten.",
    );
  },
  get Gmail() {
    return t(
      "E-Mails suchen, lesen und verwalten sowie Entw\u00FCrfe erstellen und nach Pr\u00FCfung senden.",
    );
  },
  get "Google Calendar"() {
    return t("Termine suchen und Besprechungen planen.");
  },
  get "Google Docs"() {
    return t("Dokumente lesen, erstellen und bearbeiten.");
  },
  get "Google Drive"() {
    return t(
      "Dateien suchen, lesen, erstellen, ordnen, teilen und kommentieren.",
    );
  },
  get "Google Maps"() {
    return t(
      "Orte, Bewertungen, Fotos und \u00D6ffnungszeiten finden sowie Routen planen. Verwendet deinen Google-Maps-API-Schl\u00FCssel.",
    );
  },
  get "Google Sheets"() {
    return t("Tabellen lesen, bearbeiten und formatieren.");
  },
  get "Google Slides"() {
    return t("Pr\u00E4sentationen erstellen, bearbeiten und darstellen.");
  },
  get Granola() {
    return t(
      "Besprechungsnotizen, Entscheidungen und Aufgaben f\u00FCr deine Arbeit nutzen.",
    );
  },
  get Linear() {
    return t(
      "Issues, Projekte und Kommentare suchen, erstellen und aktualisieren.",
    );
  },
  get Notion() {
    return t(
      "Dokumente, Recherchen, Besprechungen und Aufgaben in Notion bearbeiten.",
    );
  },
  get OpenStreetMap() {
    return t(
      "Orte, \u00D6ffnungszeiten und Routen aus freien OpenStreetMap-Diensten abrufen. Kein Konto erforderlich.",
    );
  },
  get Plaid() {
    return t(
      "Banken verbinden und Kontost\u00E4nde, Ums\u00E4tze, wiederkehrende Zahlungen, Anlagen und Kredite mit deinen Plaid-Zugangsdaten abfragen.",
    );
  },
  get Ramp() {
    return t(
      "Ausgaben analysieren, Belege und Freigaben verwalten sowie Finanzabl\u00E4ufe in Ramp bearbeiten.",
    );
  },
  get Signal() {
    return t(
      "Signal per QR-Code verbinden, empfangene Nachrichten, Kontakte und Gruppen lesen sowie Texte und kleine Anh\u00E4nge verwenden.",
    );
  },
  get "Slack (managed)"() {
    return t(
      "Kan\u00E4le und Unterhaltungen durchsuchen, Nachrichten senden und Canvases \u00FCber eine autorisierte Slack-App bearbeiten.",
    );
  },
  get "Slack (stealth)"() {
    return t(
      "Slack mit deiner Browsersitzung durchsuchen, Unterhaltungen lesen, Nachrichten senden und Reaktionen hinzuf\u00FCgen.",
    );
  },
  get "T3 Code"() {
    return t(
      "Programmieraufgaben in deinen T3-Code-Projekten starten, verfolgen und vorhandene Gespr\u00E4che fortsetzen.",
    );
  },
  get WhatsApp() {
    return t(
      "WhatsApp verbinden, Unterhaltungen durchsuchen und lesen sowie Nachrichten und Anh\u00E4nge senden und Chats verwalten.",
    );
  },
};
export const connectorCopy = <
  T extends {
    name: string;
    description: string;
  },
>(
  item: T,
): T => ({ ...item, description: descriptions[item.name] ?? item.description });
