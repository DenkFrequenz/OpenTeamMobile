import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  Code2,
  ExternalLink,
  Github,
  Globe,
  LoaderCircle,
  Server,
  ShieldCheck,
} from "lucide-react";
import { setLanguage, t, useLanguage, type Language } from "./locale";
import { openLink, secureRead, secureWrite } from "./platform";
import { connect, useApp } from "./store";
import {
  Button,
  ErrorBox,
  Field,
  HelpButton,
  IconButton,
  useAction,
} from "./ui";

const steps = [
  "Willkommen",
  "Sprache auswählen",
  "Gut zu wissen",
  "Deinen Server vorbereiten",
  "Server verbinden",
];

export function Setup() {
  const language = useLanguage();
  const s = useApp();
  const a = useAction();
  const [step, setStep] = useState<number | null>(null);
  const [url, setUrl] = useState(s.session?.baseUrl ?? "");
  const [username, setUsername] = useState(s.session?.user.username ?? "");
  const [password, setPassword] = useState("");
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let active = true;
    void secureRead<{ version: number; acknowledged: boolean }>("setup")
      .then((saved) => {
        if (active) setStep(saved?.version === 1 && saved.acknowledged ? 4 : 0);
      })
      .catch(() => {
        if (active) setStep(0);
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    document.querySelector(".setup")?.scrollTo(0, 0);
  }, [step]);

  function go(next: number) {
    a.setError(null);
    setStep(next);
  }
  async function chooseLanguage(next: Language) {
    await secureWrite("language", next);
    setLanguage(next);
  }

  return (
    <main className="setup" data-step={step ?? "loading"}>
      <header className="setup-brand">
        <img src="./icon.svg" width="48" height="48" alt="" />
        <strong>Open Team Mobile</strong>
      </header>
      <section className="setup-card" aria-labelledby="setup-title">
        {step === null ? (
          <LoaderCircle className="spin" aria-label={t("Wird geladen …")} />
        ) : (
          <>
            <div className="setup-toolbar">
              {step > 0 ? (
                <IconButton
                  label={t("Zurück")}
                  data-back
                  disabled={a.busy}
                  onClick={() => go(step - 1)}
                >
                  <ChevronLeft />
                </IconButton>
              ) : (
                <span />
              )}
              <span className="setup-progress">
                {t("Schritt {current} von {total}", {
                  current: step + 1,
                  total: steps.length,
                })}
              </span>
              <HelpButton label={t("Hilfe zur Einrichtung")}>
                <p>
                  {t(
                    "Hilfe und Fehlermeldungen für diese App findest du bei DenkFrequenz auf GitHub.",
                  )}
                </p>
                <Button
                  variant="secondary"
                  onClick={() =>
                    void openLink(
                      "https://github.com/DenkFrequenz/OpenTeamMobile/issues",
                    )
                  }
                >
                  <Github size={18} />
                  {t("GitHub-Hilfe öffnen")}
                </Button>
                {step >= 3 ? (
                  <p>
                    {t(
                      "Die App ist für OpenTeam 0.0.20 mit Protokoll 2 ausgelegt. Für Tresor, Modelltests und weitere Zusatzfunktionen installiere auch die Server-Erweiterungen aus dem Quellcodepaket. Die Anleitung steht dort im Ordner server-extension.",
                    )}
                  </p>
                ) : null}
              </HelpButton>
            </div>
            <h1 id="setup-title" ref={title} tabIndex={-1}>
              {t(steps[step])}
            </h1>

            {step === 0 ? (
              <>
                <p className="setup-intro">
                  {t("Verbinde Open Team Mobile mit deinem eigenen Server.")}
                </p>
                <div className="setup-welcome-icon" aria-hidden="true">
                  <Server size={42} />
                </div>
                <p className="setup-copy">
                  {t(
                    "Der Assistent führt dich in wenigen Schritten durch die Einrichtung.",
                  )}
                </p>
                <Button className="setup-next" onClick={() => go(1)}>
                  {t("Einrichtung starten")}
                  <ArrowRight size={18} />
                </Button>
              </>
            ) : null}

            {step === 1 ? (
              <>
                <p className="setup-intro">
                  {t("In welcher Sprache möchtest du die App verwenden?")}
                </p>
                <div
                  className="setup-languages"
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
                      disabled={a.busy}
                      onClick={() => void a.run(() => chooseLanguage(id))}
                    >
                      <Globe size={25} aria-hidden="true" />
                      <span lang={id}>{label}</span>
                      <span className="setup-language-check">
                        {language === id ? <Check size={18} /> : null}
                      </span>
                    </button>
                  ))}
                </div>
                <ErrorBox error={a.error} />
                <Button
                  className="setup-next"
                  disabled={a.busy}
                  onClick={() => go(2)}
                >
                  {t("Weiter")}
                  <ArrowRight size={18} />
                </Button>
              </>
            ) : null}

            {step === 2 ? (
              <>
                <div className="setup-notices">
                  <div>
                    <div className="setup-notice-heading">
                      <Globe size={23} aria-hidden="true" />
                      <h2>{t("Eigenständig entwickelt")}</h2>
                    </div>
                    <p>
                      {t(
                        "Open Team Mobile ist eine unabhängige App. Sie ist kein offizielles OpenTeam-Produkt und wird nicht in Zusammenarbeit mit dem OpenTeam-Projekt entwickelt.",
                      )}
                    </p>
                  </div>
                  <div>
                    <div className="setup-notice-heading">
                      <ShieldCheck size={23} aria-hidden="true" />
                      <h2>{t("Ohne Tracking")}</h2>
                    </div>
                    <p>
                      {t(
                        "Diese App enthält keine Tracker, Analyse-SDKs oder Werbedienste. Sie sendet keine Nutzungsstatistiken an den App-Entwickler.",
                      )}
                    </p>
                  </div>
                  <div>
                    <div className="setup-notice-heading">
                      <Code2 size={23} aria-hidden="true" />
                      <h2>Open Source</h2>
                    </div>
                    <p>
                      {t(
                        "Der Quellcode ist öffentlich einsehbar. Du darfst ihn unter der GPL-3.0 verwenden, prüfen, verändern und weitergeben.",
                      )}
                    </p>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  onClick={() =>
                    void a.run(() =>
                      openLink("https://github.com/DenkFrequenz"),
                    )
                  }
                >
                  <Github size={18} />
                  {t("DenkFrequenz auf GitHub")}
                  <ExternalLink size={16} />
                </Button>
                <ErrorBox error={a.error} />
                <Button
                  className="setup-next"
                  disabled={a.busy}
                  onClick={() => go(3)}
                >
                  {t("Verstanden und weiter")}
                  <ArrowRight size={18} />
                </Button>
              </>
            ) : null}

            {step === 3 ? (
              <>
                <p className="setup-intro">
                  {t(
                    "Installiere OpenTeam auf deinem eigenen Linux-Server. Die offizielle Anleitung führt dich durch die Installation.",
                  )}
                </p>
                <Button
                  variant="secondary"
                  onClick={() =>
                    void a.run(() => openLink("https://openteam.so/docs"))
                  }
                >
                  {t("Offizielle Serveranleitung öffnen")}
                  <ExternalLink size={18} />
                </Button>
                <div className="setup-server-note">
                  <ShieldCheck size={24} aria-hidden="true" />
                  <p>
                    {t(
                      "Richte eine HTTPS-Adresse mit gültigem Zertifikat und dein Benutzerkonto ein. Wenn dein Server bereits läuft, kannst du direkt fortfahren.",
                    )}
                  </p>
                </div>
                <p className="setup-copy">
                  {t(
                    "Vorhandene Modelle, Anbieter und Einstellungen lädt die App von deinem Server. Du musst sie hier nicht erneut einrichten.",
                  )}
                </p>
                <ErrorBox error={a.error} />
                <Button
                  className="setup-next"
                  busy={a.busy}
                  onClick={() =>
                    void a.run(async () => {
                      await secureWrite("setup", {
                        version: 1,
                        acknowledged: true,
                      });
                      go(4);
                    })
                  }
                >
                  {t("Mein Server ist bereit")}
                  <ArrowRight size={18} />
                </Button>
              </>
            ) : null}

            {step === 4 ? (
              <>
                <p className="setup-intro">
                  {t(
                    "Melde dich mit deinen vorhandenen Server-Zugangsdaten an.",
                  )}
                </p>
                <form
                  className="setup-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void a.run(async () => {
                      await connect(url, username, password);
                      setPassword("");
                    });
                  }}
                >
                  <Field label={t("Serveradresse")}>
                    <input
                      type="text"
                      inputMode="url"
                      autoComplete="url"
                      autoCapitalize="none"
                      spellCheck={false}
                      required
                      disabled={a.busy}
                      placeholder="https://team.example.com"
                      value={url}
                      onChange={(event) => setUrl(event.target.value)}
                    />
                  </Field>
                  <Field label={t("Benutzername")}>
                    <input
                      autoComplete="username"
                      autoCapitalize="none"
                      required
                      disabled={a.busy}
                      value={username}
                      onChange={(event) => setUsername(event.target.value)}
                    />
                  </Field>
                  <Field label={t("Passwort")}>
                    <input
                      type="password"
                      autoComplete="current-password"
                      required
                      disabled={a.busy}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                    />
                  </Field>
                  <ErrorBox error={a.error ?? s.error} />
                  <Button className="setup-next" busy={a.busy}>
                    {t("Mit meinem Team verbinden")}
                    <ArrowRight size={18} />
                  </Button>
                </form>
              </>
            ) : null}
          </>
        )}
      </section>
    </main>
  );
}
