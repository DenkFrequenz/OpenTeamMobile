import { ReadAloudSettings } from "./ReadAloud";
import { Volume2 } from "lucide-react";
import { LanguageSettings } from "./LanguageSettings";
import { PrivacySettings } from "./PrivacySettings";
import { t, locale, useLanguage } from "./locale";
import { DesignPicker, designs, type DesignId } from "./Designs";
import { Models } from "./Models";
import { useEffect, useState } from "react";
import { SystemBars, SystemBarsStyle } from "@capacitor/core";
import { Guide } from "./Guide";
import { DeletionDialog } from "./DeletionDialog";
import { appVersion } from "./version";
import { repositoryIssuesUrl } from "./support";
import {
  Palette,
  Network,
  Clock3,
  CircleHelp,
  Info,
  LockKeyhole,
  Bell,
  Brain,
  ChevronRight,
  Cpu,
  Globe,
  LogOut,
  Mic,
  Plug,
  ShieldCheck,
  Moon,
  ExternalLink,
  BookOpen,
  Github,
  Server,
} from "lucide-react";
import type {
  InferenceProviderAuthSessionView,
  ServerSettingsView,
  TranscriptionSettingsInput,
  TranscriptionSettingsView,
} from "@openteam/contracts";
import {
  api,
  disconnect,
  refresh,
  toast,
  useApp,
} from "./store";
import {
  isNative,
  native,
  openLink,
  secureRead,
  secureWrite,
  type NativeStatus,
} from "./platform";
import {
  Badge,
  Button,
  Confirm,
  ErrorBox,
  Field,
  PageHeader,
  Section,
  SettingsPage,
  useAction,
} from "./ui";
import { Connections } from "./Connections";
import { ApiConnections } from "./ApiConnections";
import { Vault } from "./Vault";
import { TimeZoneSelect } from "./TimeZoneSelect";
export type Preferences = {
  design?: DesignId;
  effects?: boolean;
  theme: "dark" | "light" | "system";
  textSize: "normal" | "large";
};
export function applyPreferences(p: Preferences) {
  document.documentElement.dataset.design = designs.some(
    (d) => d.id === p.design,
  )
    ? p.design!
    : "aurora";
  document.documentElement.dataset.effects = p.effects === false ? "off" : "on";
  document.documentElement.dataset.theme =
    p.theme === "system"
      ? matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light"
      : p.theme;
  document.documentElement.dataset.text = p.textSize;
  if (isNative) {
    void SystemBars.setStyle({
      style:
        document.documentElement.dataset.theme === "light"
          ? SystemBarsStyle.Light
          : SystemBarsStyle.Dark,
    }).catch((error: unknown) =>
      console.warn(t("Systemleisten konnten nicht angepasst werden"), error),
    );
  }
}
function Licenses({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState(t("Lizenzen werden geladen \u2026"));
  useEffect(() => {
    void fetch("./licenses.txt")
      .then((r) => r.text())
      .then(setText)
      .catch(() =>
        setText(
          t("Die Lizenztexte liegen auch im mitgelieferten Quellcodepaket."),
        ),
      );
  }, []);
  return (
    <SettingsPage title={t("Open-Source-Lizenzen")} onClose={onClose}>
      <pre
        style={{
          whiteSpace: "pre-wrap",
          overflowWrap: "anywhere",
          fontSize: 12,
        }}
      >
        {text}
      </pre>
    </SettingsPage>
  );
}
function Notifications({ onClose }: { onClose: () => void }) {
  const [status, setStatus] = useState<NativeStatus | null>(null);
  const a = useAction();
  useEffect(() => {
    if (isNative)
      void a.run(async () => setStatus(await native.notificationStatus()));
  }, []);
  return (
    <SettingsPage
      title={t("Benachrichtigungen")}
      help={{
        label: t("Hilfe"),
        content: (
          <>
            <p>
              {t(
                "Der Android-Hintergrundempfang verbindet sich direkt mit deinem OpenTeam-Server. Er ben\u00F6tigt weder Google-Push noch einen zus\u00E4tzlichen Vermittlungsserver.",
              )}
            </p>
            <p className="subtle">
              {t(
                "Android zeigt daf\u00FCr eine dauerhafte Empfangsbenachrichtigung. Du kannst den Empfang dort oder hier jederzeit beenden. Im Sperrbildschirm erscheint nur ein Hinweis auf eine neue Nachricht, kein Chatinhalt.",
              )}
            </p>
            <p>
              {t(
                "F\u00FCr zeitnahen Empfang bei ausgeschaltetem Display muss Android den Hintergrundbetrieb erlauben.",
              )}
            </p>
          </>
        ),
      }}
      onClose={onClose}
    >
      {isNative ? (
        <>
          <label className="toggle-row">
            <span>{t("Nachrichten im Hintergrund empfangen")}</span>
            <input
              type="checkbox"
              disabled={a.busy}
              checked={status?.enabled ?? false}
              onChange={(e) =>
                void a.run(async () =>
                  setStatus(
                    await native.notifications({ enabled: e.target.checked }),
                  ),
                )
              }
            />
          </label>

          <div className="status-list">
            <span>{t("Verbindung")}</span>
            <strong>
              {status?.connected
                ? t("Mit Server verbunden")
                : t("Noch keine Verbindung")}
            </strong>
            <span>{t("Letzter Kontakt")}</span>
            <strong>
              {status?.lastContact
                ? new Date(status.lastContact).toLocaleTimeString(locale())
                : "–"}
            </strong>
            <span>{t("Android-Berechtigung")}</span>
            <strong>
              {status?.notificationPermission
                ? t("Erteilt")
                : t("Noch nicht erteilt")}
            </strong>
          </div>
          {status && !status.batteryExempt ? (
            <>
              <Button
                variant="secondary"
                onClick={() => void a.run(() => native.openBatterySettings())}
              >
                {t("Android-Akkueinstellungen \u00F6ffnen")}
              </Button>
            </>
          ) : null}
          <Button
            variant="ghost"
            onClick={() =>
              void a.run(async () =>
                setStatus(await native.notificationStatus()),
              )
            }
          >
            {t("Status aktualisieren")}
          </Button>
        </>
      ) : (
        <p className="subtle">
          {t(
            "Der Hintergrundempfang ist in der installierten Android-App verf\u00FCgbar. Die Browser-Vorschau empf\u00E4ngt nur w\u00E4hrend der ge\u00F6ffneten Sitzung.",
          )}
        </p>
      )}
      <ErrorBox error={a.error} />
    </SettingsPage>
  );
}
export function Settings() {
  const s = useApp(),
    language = useLanguage();
  const [page, setPage] = useState(""),
    [logout, setLogout] = useState(false),
    [clearChats, setClearChats] = useState(false);
  const [prefs, setPrefs] = useState<Preferences>({
    theme: "dark",
    textSize: "normal",
  });
  const [zone, setZone] = useState(
    Intl.DateTimeFormat().resolvedOptions().timeZone,
  );
  const a = useAction();
  useEffect(() => {
    void secureRead<Preferences>("preferences").then((p) => {
      if (p) setPrefs(p);
    });
    void api()
      .userTimeZone()
      .then((z) =>
        setZone(
          (
            z as {
              timeZone?: string;
            }
          ).timeZone ?? zone,
        ),
      )
      .catch(() => {});
  }, []);
  const changePrefs = (p: Preferences) => {
    setPrefs(p);
    applyPreferences(p);
    void secureWrite("preferences", p);
  };
  if (page === "connections") return <Connections onBack={() => setPage("")} />;
  if (page === "skills")
    return <Connections mode="skills" onBack={() => setPage("")} />;
  if (page === "api-keys") return <ApiConnections onBack={() => setPage("")} />;
  const groups = [
    {
      title: t("Dein Team"),
      items: [
        { id: "vault", icon: ShieldCheck, label: t("Gemeinsamer Tresor") },
        { id: "api-keys", icon: Plug, label: t("APIs & Verbindungen") },
        { id: "models", icon: Cpu, label: t("Modell & Anbieter") },
        { id: "connections", icon: Network, label: t("MCP & Konnektoren") },
        { id: "skills", icon: Brain, label: t("Eigene Skills") },
      ],
    },
    {
      title: t("Deine App"),
      items: [
        { id: "designs", icon: Palette, label: t("Design & Effekte") },
        { id: "language", icon: Globe, label: t("Sprache") },
        { id: "reading", icon: Volume2, label: t("Vorlesen") },
        { id: "notifications", icon: Bell, label: t("Benachrichtigungen") },
        { id: "time", icon: Clock3, label: t("Zeit & Routinen") },
      ],
    },
    {
      title: t("Verwaltung & Hilfe"),
      items: [
        { id: "server", icon: Server, label: "Server" },
        { id: "privacy", icon: LockKeyhole, label: t("Daten & Datenschutz") },
        { id: "guide", icon: CircleHelp, label: t("Hilfe") },
        { id: "about", icon: Info, label: t("\u00DCber Open Team Mobile") },
      ],
    },
  ];
  return (
    <>
      <PageHeader title={t("Einstellungen")} />
      <div className="page-content settings-page settings-menu">
        {groups.map((group) => (
          <section className="settings-group" key={group.title}>
            <h2>{t(group.title)}</h2>
            <div className="settings-list">
              {group.items.map((item) => (
                <button
                  className="setting-row"
                  key={item.id}
                  onClick={() => setPage(item.id)}
                >
                  <span className="setting-icon">
                    <item.icon size={21} />
                  </span>
                  <span className="setting-label">{t(item.label)}</span>
                  {item.id === "language" ? (
                    <small>
                      {language === "de" ? t("Deutsch") : "English"}
                    </small>
                  ) : null}
                  {item.id === "server" ? (
                    <i
                      className={`server-dot ${s.connection === "online" ? "connected" : ""}`}
                      aria-label={
                        s.connection === "online"
                          ? t("Verbunden")
                          : t("Offline")
                      }
                    />
                  ) : null}
                  <ChevronRight className="setting-chevron" size={17} />
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
      {page === "designs" ? (
        <DesignPicker
          preferences={prefs}
          onChange={changePrefs}
          onClose={() => setPage("")}
        />
      ) : null}
      {page === "reading" ? <ReadAloudSettings onClose={() => setPage("")} /> : null}
      {page === "language" ? (
        <LanguageSettings onClose={() => setPage("")} />
      ) : null}
      {page === "vault" ? <Vault onClose={() => setPage("")} /> : null}
      {page === "models" ? <Models onClose={() => setPage("")} /> : null}
      {page === "guide" ? <Guide onClose={() => setPage("")} /> : null}
      {page === "notifications" ? (
        <Notifications onClose={() => setPage("")} />
      ) : null}
      {page === "server" ? (
        <SettingsPage title="Server" onClose={() => setPage("")}>
          <dl className="server-details">
            <dt>{t("Adresse")}</dt>
            <dd>{s.session?.baseUrl}</dd>
            <dt>{t("Benutzername")}</dt>
            <dd>{s.session?.user.username}</dd>
            <dt>{t("Verbindung")}</dt>
            <dd>
              {s.connection === "online"
                ? t("Verbunden")
                : t("Verbindung prüfen")}
            </dd>
          </dl>
          <ErrorBox error={a.error} />
          <Button
            variant="secondary"
            busy={a.busy}
            onClick={() =>
              void a.run(async () => {
                await refresh();
                toast(t("Verbindung aktualisiert."));
              })
            }
          >
            {t("Verbindung erneuern")}
          </Button>
          <Button variant="danger" onClick={() => setLogout(true)}>
            <LogOut size={18} />
            {t("Abmelden")}
          </Button>
        </SettingsPage>
      ) : null}
      {page === "time" ? (
        <SettingsPage title={t("Zeit & Routinen")} onClose={() => setPage("")}>
          <TimeZoneSelect value={zone} onChange={setZone} />
          <Button
            busy={a.busy}
            onClick={() =>
              void a.run(async () => {
                new Intl.DateTimeFormat(locale(), { timeZone: zone });
                await api().updateUserTimeZone({ overrideTimeZone: zone });
                toast(t("Zeitzone gespeichert."));
              })
            }
          >
            {t("Zeitzone speichern")}
          </Button>
          <ErrorBox error={a.error} />
        </SettingsPage>
      ) : null}
      {page === "privacy" ? (
        <PrivacySettings
          onClose={() => setPage("")}
          onClearChats={() => setClearChats(true)}
        />
      ) : null}
      {page === "about" || page === "licenses" ? (
        <SettingsPage
          title={t("\u00DCber Open Team Mobile")}
          onClose={() => setPage("")}
          className="about-settings"
          help={{
            label: t("Hilfe"),
            content: (
              <>
                <p>{t("Eigenständige Android-App für OpenTeam.")}</p>
                <p>
                  {t(
                    "Basiert auf dem offiziellen Client-Protokoll. Der Quellcode steht unter der GPL-3.0.",
                  )}
                </p>
              </>
            ),
          }}
        >
          <div className="about-identity">
            <strong>Open Team Mobile</strong>
            <span>Version {appVersion}</span>
          </div>
          <div className="about-meta">
            <span>OpenTeam v0.0.21</span>
            <span>{t("Protokoll 2")}</span>
            <span>GPL-3.0</span>
          </div>
          <div className="about-links">
            <Button
              variant="secondary"
              aria-label={t("Open-Source-Lizenzen")}
              onClick={() => setPage("licenses")}
            >
              <BookOpen size={18} />
              {t("Lizenzen")}
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                void openLink("https://github.com/raghavpillai/openteam")
              }
            >
              <ExternalLink size={18} />
              {t("OpenTeam-Projekt")}
            </Button>
          </div>
          <Button
            className="about-support"
            variant="secondary"
            onClick={() => void openLink(repositoryIssuesUrl)}
          >
            <Github size={20} />
            <span>
              {t("Support & Fehler melden")}
              <small>OpenTeamMobile · GitHub Issues</small>
            </span>
            <ExternalLink size={16} />
          </Button>
        </SettingsPage>
      ) : null}
      {page === "licenses" ? (
        <Licenses onClose={() => setPage("about")} />
      ) : null}
      {logout ? (
        <Confirm
          title={t("Vom Server abmelden?")}
          onCancel={() => setLogout(false)}
          onConfirm={disconnect}
        >
          {t(
            "Nicht gesendete Nachrichten und lokale Entw\u00FCrfe werden von diesem Ger\u00E4t entfernt.",
          )}
        </Confirm>
      ) : null}
      {clearChats ? (
        <DeletionDialog
          target={{ kind: "all" }}
          onClose={() => setClearChats(false)}
        />
      ) : null}
    </>
  );
}
