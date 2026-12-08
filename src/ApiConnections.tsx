import { t } from "./locale";
import { useEffect, useState } from "react";
import {
  ChevronRight,
  Globe,
  KeyRound,
  Mic,
  Plus,
  Search,
  ShieldCheck,
  RefreshCw,
} from "lucide-react";
import type { TranscriptionSettingsView } from "@openteam/contracts";
import {
  WEB_PROVIDER_LISTS,
  type WebProvidersView,
  type WebProvidersInput,
  type WebTool,
} from "../vendor/packages/contracts/src/web-search";
import { api, request, toast } from "./store";
import {
  Badge,
  Button,
  Confirm,
  Empty,
  ErrorBox,
  Field,
  IconButton,
  SettingsPage,
  SearchDock,
  Sheet,
  useAction,
} from "./ui";
import { CredentialEditor, type Entry } from "./Vault";
import { VoiceSettings } from "./VoiceSettings";
const webTools: WebTool[] = ["search", "fetch"];
const webCatalog = [
  ...new Map(
    webTools.flatMap((tool) => WEB_PROVIDER_LISTS[tool]).map((p) => [p.id, p]),
  ).values(),
];
const voiceCatalog = [
  {
    id: "deepgram",
    name: "Deepgram",
    get detail() {
      return t("Sprachnachrichten in Text umwandeln");
    },
  },
  {
    id: "openai",
    get name() {
      return t("OpenAI \u00B7 Sprache");
    },
    get detail() {
      return t("Spracherkennung \u00FCber die OpenAI-API");
    },
  },
  {
    id: "openai-compatible",
    get name() {
      return t("Eigener Sprachdienst");
    },
    get detail() {
      return t("Eigene kompatible Transkriptions-API");
    },
  },
] as const;
const voiceName = (id: string) =>
  voiceCatalog.find((p) => p.id === id)?.name ?? id;
function WebService({
  provider,
  onClose,
}: {
  provider: string;
  onClose: () => void;
}) {
  const info = webCatalog.find((p) => p.id === provider)!;
  const tools = webTools.filter((tool) =>
    WEB_PROVIDER_LISTS[tool].some((p) => p.id === provider),
  );
  const [data, setData] = useState<WebProvidersView | null>(null),
    [key, setKey] = useState(""),
    [enabled, setEnabled] = useState<Record<string, boolean>>({}),
    [remove, setRemove] = useState(false);
  const a = useAction();
  const load = async () => {
    const result = await api().webProviders();
    setData(result);
    setEnabled(
      Object.fromEntries(
        tools.map((tool) => [tool, result[tool].selected === provider]),
      ),
    );
  };
  useEffect(() => {
    void a.run(load);
  }, [provider]);
  const saved = tools.some(
    (tool) => data?.[tool].providers[provider]?.secretSaved,
  );
  return (
    <Sheet
      title={info.name === "Built-in" ? t("Webseiten direkt lesen") : info.name}
      help={{
        label: t("Hilfe"),
        content: (
          <>
            <p>
              {t(
                "Dieser Dienst steht den Webwerkzeugen aller Agenten zur Verf\u00FCgung. Du legst fest, wof\u00FCr er verwendet wird.",
              )}
            </p>
            <p className="subtle">
              {t(
                "F\u00FCr jedes Webwerkzeug ist jeweils ein Dienst aktiv. Ein Wechsel ersetzt dessen bisherige Auswahl.",
              )}
            </p>
          </>
        ),
      }}
      onClose={onClose}
    >
      <ErrorBox error={a.error} />
      {data ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void a.run(async () => {
              const patch: WebProvidersInput = {};
              for (const tool of tools)
                patch[tool] = {
                  ...(enabled[tool]
                    ? { selected: provider }
                    : data[tool].selected === provider
                      ? { selected: null }
                      : {}),
                  ...(key.trim()
                    ? { providers: { [provider]: { apiKey: key.trim() } } }
                    : {}),
                };
              await api().updateWebProviders(patch);
              setKey("");
              await load();
              toast(t("API-Verbindung auf dem Server gespeichert."));
            });
          }}
        >
          {info.fields.length ? (
            <Field
              label={t("API-Schl\u00FCssel")}
              hint={
                saved
                  ? t(
                      "Ein Schl\u00FCssel ist gespeichert. Leer lassen, um ihn zu behalten.",
                    )
                  : t("Schl\u00FCssel dieses Dienstes eingeben.")
              }
            >
              <input
                type="password"
                autoComplete="off"
                value={key}
                onChange={(e) => setKey(e.target.value)}
              />
            </Field>
          ) : null}
          {tools.map((tool) => (
            <label className="toggle-row" key={tool}>
              <span>
                {tool === "search"
                  ? t("F\u00FCr Websuche verwenden")
                  : t("Zum Lesen von Webseiten verwenden")}
              </span>
              <input
                type="checkbox"
                checked={!!enabled[tool]}
                onChange={(e) =>
                  setEnabled({ ...enabled, [tool]: e.target.checked })
                }
              />
            </label>
          ))}

          <div className="actions wrap">
            <Button busy={a.busy}>{t("Speichern")}</Button>
            <Button
              type="button"
              variant="secondary"
              busy={a.busy}
              disabled={
                !!key || !tools.some((t) => data[t].providers[provider]?.ready)
              }
              onClick={() =>
                void a.run(async () => {
                  const ready = tools.filter(
                    (t) => data[t].providers[provider]?.ready,
                  );
                  for (const tool of ready) {
                    const next = await api().checkWebProvider({
                      tool,
                      provider,
                    });
                    setData(next);
                    const check = next[tool].providers[provider]?.check;
                    if (check?.status !== "passed")
                      throw new Error(
                        check?.message || t("Verbindungstest fehlgeschlagen."),
                      );
                  }
                  toast(
                    t(
                      "Verbindung mit den gespeicherten Zugangsdaten gepr\u00FCft.",
                    ),
                  );
                })
              }
            >
              {t("Verbindung pr\u00FCfen")}
            </Button>
          </div>
          {saved ? (
            <Button
              type="button"
              variant="danger"
              onClick={() => setRemove(true)}
            >
              {t("Schl\u00FCssel entfernen")}
            </Button>
          ) : null}
        </form>
      ) : (
        <p>{t("Verbindung wird geladen \u2026")}</p>
      )}
      {remove ? (
        <Confirm
          title={t("{n0} trennen?", { n0: info.name })}
          confirmLabel={t("Schl\u00FCssel entfernen")}
          onCancel={() => setRemove(false)}
          onConfirm={async () => {
            const patch: WebProvidersInput = {};
            for (const tool of tools)
              patch[tool] = {
                ...(data?.[tool].selected === provider
                  ? { selected: null }
                  : {}),
                providers: { [provider]: { apiKey: null } },
              };
            await api().updateWebProviders(patch);
            await load();
            setRemove(false);
          }}
        >
          {t(
            "Der Schl\u00FCssel wird f\u00FCr alle Webwerkzeuge dieses Dienstes entfernt. Andere Anbieter bleiben unver\u00E4ndert.",
          )}
        </Confirm>
      ) : null}
    </Sheet>
  );
}
export function ApiConnections({ onBack }: { onBack: () => void }) {
  const [web, setWeb] = useState<WebProvidersView | null>(null),
    [voice, setVoice] = useState<TranscriptionSettingsView | null>(null),
    [entries, setEntries] = useState<Entry[]>([]),
    [query, setQuery] = useState(""),
    [adding, setAdding] = useState(false),
    [catalogQuery, setCatalogQuery] = useState("");
  const [selectedWeb, setSelectedWeb] = useState<string | null>(null),
    [selectedVoice, setSelectedVoice] = useState<
      TranscriptionSettingsView["provider"] | null
    >(null),
    [selectedEntry, setSelectedEntry] = useState<Entry | null>(null),
    [createApi, setCreateApi] = useState<string | null>(null);
  const a = useAction();
  const load = () =>
    void a.run(async () => {
      const [w, v, e] = await Promise.all([
        api().webProviders(),
        api().transcriptionSettings(),
        request<{
          entries: Entry[];
        }>("/api/v0/private-vault"),
      ]);
      setWeb(w);
      setVoice(v);
      setEntries(e.entries.filter((e) => e.kind === "api"));
    });
  useEffect(load, []);
  const match = (text: string, q = query) =>
    text.toLocaleLowerCase("de").includes(q.toLocaleLowerCase("de"));
  const installedWeb = webCatalog.filter((p) =>
    webTools.some(
      (t) =>
        web?.[t].providers[p.id]?.secretSaved || web?.[t].selected === p.id,
    ),
  );
  const webStatus = (id: string) => {
    const active = webTools.filter((t) => web?.[t].selected === id);
    const checks = active.map((t) => web?.[t].providers[id]?.check?.status);
    return !active.length
      ? t("Nicht verwendet")
      : checks.includes("failed")
        ? t("Pr\u00FCfung fehlgeschlagen")
        : checks.length && checks.every((s) => s === "passed")
          ? t("Verbindung gepr\u00FCft")
          : t("Ausgew\u00E4hlt \u00B7 nicht gepr\u00FCft");
  };
  const filteredWeb = installedWeb.filter((p) =>
    match(
      (p.name === "Built-in" ? t("Webseiten direkt lesen") : p.name) +
        t("Websuche Webseiten"),
    ),
  );
  const visibleVoice =
    voice &&
    (voice.hasApiKey || voice.enabled) &&
    match(voiceName(voice.provider) + t("Sprache Audio Transkription"));
  const filteredEntries = entries.filter((e) =>
    match(e.label + " " + e.hint + " " + e.baseUrl + " " + e.description),
  );
  const close = () => {
    setSelectedWeb(null);
    setSelectedVoice(null);
    setSelectedEntry(null);
    setCreateApi(null);
    load();
  };
  const chooseApi = (service: string) => {
    const entry =
      service === "2captcha"
        ? entries.find((e) => (e.service || e.hint) === "2captcha")
        : undefined;
    if (entry) setSelectedEntry(entry);
    else setCreateApi(service);
    setAdding(false);
  };
  return (
    <SettingsPage
      title={t("APIs & Verbindungen")}
      help={{
        label: t("Hilfe"),
        content: (
          <>
            <p className="services-footnote">
              {t(
                "\u201EEingerichtet\u201C und \u201Efreigegeben\u201C beschreiben deine Einstellungen. Einen Dienst testest du in seinen Details. Das KI-Modell f\u00FCr Antworten w\u00E4hlst du unter \u201EModell & Anbieter\u201C.",
              )}
            </p>
          </>
        ),
      }}
      closeAsBack
      onClose={onBack}
      contained={false}
      footer={
        <SearchDock
          label={t("Verbindungen durchsuchen")}
          placeholder={t("Nach Dienst oder Aufgabe suchen")}
          value={query}
          onChange={setQuery}
        />
      }
    >
      <div className="page-content api-connections api-workspace">
        <div className="services-intro">
          <Button
            onClick={() => {
              setCatalogQuery("");
              setAdding(true);
            }}
          >
            <Plus size={18} />
            {t("Verbindung hinzuf\u00FCgen")}
          </Button>
          <IconButton
            label={t("Verbindungen aktualisieren")}
            onClick={load}
            disabled={a.busy}
          >
            <RefreshCw size={19} />
          </IconButton>
        </div>
        <ErrorBox error={a.error} />
        {a.busy && !web ? (
          <p className="subtle">{t("Deine Dienste werden geladen \u2026")}</p>
        ) : null}
        {web && (!query || filteredWeb.length > 0) ? (
          <section className="service-section">
            <header>
              <span className="service-section-icon">
                <Globe size={20} />
              </span>
              <div>
                <h3>{t("Web & Recherche")}</h3>
                <p>{t("Informationen suchen und Webseiten lesen")}</p>
              </div>
            </header>
            <div className="service-stack">
              {filteredWeb.map((p) => {
                const builtin = p.name === "Built-in";
                return (
                  <button
                    className="api-service-row"
                    key={p.id}
                    onClick={() => setSelectedWeb(p.id)}
                  >
                    <span className="api-service-icon">
                      <Globe size={21} />
                    </span>
                    <span>
                      <strong>
                        {builtin ? t("Webseiten direkt lesen") : p.name}
                      </strong>
                      <small>
                        {builtin
                          ? t(
                              "Liest bekannte Webadressen. Kein API-Schl\u00FCssel n\u00F6tig.",
                            )
                          : t(
                              "Externer Dienst f\u00FCr die Webwerkzeuge deiner Agenten.",
                            )}
                      </small>
                      <span className="service-meta">
                        <Badge tone="neutral">
                          {builtin
                            ? t("In OpenTeam enthalten")
                            : webStatus(p.id)}
                        </Badge>
                      </span>
                    </span>
                    <ChevronRight size={17} />
                  </button>
                );
              })}
              {!web?.search.selected && !query ? (
                <div className="service-note">
                  <Search size={17} />
                  <span>
                    <strong>{t("Websuche noch nicht verbunden")}</strong>
                    <small>
                      {t(
                        "\u00DCber \u201EVerbindung hinzuf\u00FCgen\u201C z. B. Tavily einrichten.",
                      )}
                    </small>
                  </span>
                </div>
              ) : null}
            </div>
          </section>
        ) : null}
        {voice && (!query || visibleVoice) ? (
          <section className="service-section">
            <header>
              <span className="service-section-icon voice">
                <Mic size={20} />
              </span>
              <div>
                <h3>{t("Spracherkennung")}</h3>
                <p>{t("Sprachnachrichten in Text umwandeln")}</p>
              </div>
            </header>
            <div className="service-stack">
              {voice && visibleVoice ? (
                <button
                  className="api-service-row"
                  onClick={() => setSelectedVoice(voice.provider)}
                >
                  <span className="api-service-icon voice">
                    <Mic size={21} />
                  </span>
                  <span>
                    <strong>{voiceName(voice.provider)}</strong>
                    <small>{t("Wandelt deine Aufnahme in Text um.")}</small>
                    <span className="service-meta">
                      <Badge tone="neutral">
                        {!voice.enabled
                          ? t("Ausgeschaltet")
                          : voice.hasApiKey
                            ? t("Eingerichtet \u00B7 eingeschaltet")
                            : t("Schl\u00FCssel fehlt")}
                      </Badge>
                      <span>
                        {t("Sprachmodell:") + " "}
                        {voice.model}
                      </span>
                    </span>
                  </span>
                  <ChevronRight size={17} />
                </button>
              ) : (
                <p className="service-empty">
                  {t(
                    "Noch kein Sprachdienst eingerichtet. Verf\u00FCgbar sind unter anderem Deepgram und OpenAI.",
                  )}
                </p>
              )}
            </div>
          </section>
        ) : null}
        {web && filteredEntries.length > 0 ? (
          <section className="service-section">
            <header>
              <span className="service-section-icon custom">
                <KeyRound size={20} />
              </span>
              <div>
                <h3>{t("Weitere Werkzeuge")}</h3>
                <p>{t("2Captcha und deine eigenen HTTP-APIs")}</p>
              </div>
            </header>
            <div className="service-stack">
              {filteredEntries.map((entry) => (
                <button
                  className="api-service-row"
                  key={entry.id}
                  onClick={() => setSelectedEntry(entry)}
                >
                  <span className="api-service-icon custom">
                    <KeyRound size={21} />
                  </span>
                  <span>
                    <strong>{entry.label}</strong>
                    <small>
                      {entry.description ||
                        ((entry.service || entry.hint) === "2captcha"
                          ? t(
                              "CAPTCHA-Dienst f\u00FCr beauftragte Browseraufgaben.",
                            )
                          : t(
                              "Eigener API-Dienst f\u00FCr die Aufgaben deines Teams.",
                            ))}
                    </small>
                    <span className="service-meta">
                      <Badge tone="neutral">
                        {entry.configured === false
                          ? t("Einrichtung erg\u00E4nzen")
                          : entry.enabled
                            ? t("F\u00FCr Agenten freigegeben")
                            : t("Nicht freigegeben")}
                      </Badge>
                    </span>
                    <small className="service-address">
                      {entry.baseUrl ||
                        ((entry.service || entry.hint) === "2captcha"
                          ? "https://api.2captcha.com"
                          : t("API-Adresse erg\u00E4nzen"))}
                    </small>
                  </span>
                  <ChevronRight size={17} />
                </button>
              ))}
              {!filteredEntries.length ? (
                <p className="service-empty">
                  {t(
                    "Hier erscheinen deine zus\u00E4tzlichen Dienste, sobald du sie verbunden hast.",
                  )}
                </p>
              ) : null}
            </div>
          </section>
        ) : null}
        {query &&
        !filteredWeb.length &&
        !visibleVoice &&
        !filteredEntries.length ? (
          <Empty icon={<Search />} title={t("Kein passender Dienst")}>
            {t("Versuche einen anderen Namen oder eine Aufgabe.")}
          </Empty>
        ) : null}
      </div>
      {adding ? (
        <Sheet
          title={t("Verbindung hinzuf\u00FCgen")}
          onClose={() => setAdding(false)}
          footer={
            <SearchDock
              label={t("Dienste durchsuchen")}
              placeholder="Tavily, Deepgram, 2Captcha …"
              value={catalogQuery}
              onChange={setCatalogQuery}
            />
          }
        >
          <div className="api-catalog">
            {webCatalog
              .filter((p) => match(p.name, catalogQuery))
              .map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    setSelectedWeb(p.id);
                    setAdding(false);
                  }}
                >
                  <Globe size={21} />
                  <span>
                    <strong>
                      {p.name === "Built-in"
                        ? t("Webseiten direkt lesen")
                        : p.name}
                    </strong>
                    <small>
                      {webTools
                        .filter((t) =>
                          WEB_PROVIDER_LISTS[t].some((x) => x.id === p.id),
                        )
                        .map((tool) =>
                          tool === "search"
                            ? t("Websuche")
                            : t("Webseiten lesen"),
                        )
                        .join(" · ")}
                    </small>
                  </span>
                  <ChevronRight size={18} />
                </button>
              ))}
            {voiceCatalog
              .filter((p) => match(p.name, catalogQuery))
              .map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    setSelectedVoice(p.id);
                    setAdding(false);
                  }}
                >
                  <Mic size={21} />
                  <span>
                    <strong>{p.name}</strong>
                    <small>{p.detail}</small>
                  </span>
                  <ChevronRight size={18} />
                </button>
              ))}
            {match("2Captcha CAPTCHA", catalogQuery) ? (
              <button onClick={() => chooseApi("2captcha")}>
                <KeyRound size={21} />
                <span>
                  <strong>2Captcha</strong>
                  <small>{t("CAPTCHA-Dienst f\u00FCr Browseraufgaben")}</small>
                </span>
                <ChevronRight size={18} />
              </button>
            ) : null}
            {match(t("Eigene API HTTP REST"), catalogQuery) ? (
              <button onClick={() => chooseApi("custom")}>
                <Plus size={21} />
                <span>
                  <strong>{t("Eigene API")}</strong>
                  <small>
                    {t("Adresse, Anmeldung, Header und Dokumentation")}
                  </small>
                </span>
                <ChevronRight size={18} />
              </button>
            ) : null}
          </div>
        </Sheet>
      ) : null}
      {selectedWeb ? (
        <WebService provider={selectedWeb} onClose={close} />
      ) : null}
      {selectedVoice ? (
        <VoiceSettings provider={selectedVoice} onClose={close} />
      ) : null}
      {selectedEntry ? (
        <CredentialEditor
          entry={selectedEntry}
          kind="api"
          onClose={close}
          onDone={load}
        />
      ) : null}
      {createApi ? (
        <CredentialEditor
          kind="api"
          service={createApi}
          onClose={close}
          onDone={load}
        />
      ) : null}
    </SettingsPage>
  );
}
