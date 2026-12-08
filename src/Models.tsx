import { t, locale } from "./locale";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Cpu, Plus, RefreshCw, Trash2 } from "lucide-react";
import type {
  ServerInferenceSettings,
  InferenceProviderView,
  PiReasoningLevel,
} from "@openteam/contracts";
import { api, request, refresh, toast } from "./store";
import {
  Badge,
  Button,
  Confirm,
  ErrorBox,
  Field,
  IconButton,
  Section,
  Sheet,
  SettingsPage,
  SearchDock,
  useAction,
} from "./ui";
import { ProviderAuth } from "./ProviderAuth";
type Model = {
  providerId: string;
  modelId: string;
  name: string;
  recent: boolean;
  input: string[];
  contextWindow: number;
  reasoningLevels: PiReasoningLevel[];
  defaultReasoningLevel: PiReasoningLevel;
  check?: {
    status: "ready" | "denied" | "failed";
    checkedAt: string;
    message: string;
  };
};
type Catalog = {
  providers: InferenceProviderView[];
  models: Model[];
  fallbacks: ServerInferenceSettings[];
  checking: boolean;
  checkError: string | null;
};
const control = <T,>(action: string, body: unknown) =>
  request<T>("/api/v0/model-control/" + action, {
    method: "POST",
    body: JSON.stringify(body),
  });
const levels: Record<PiReasoningLevel, string> = {
  get off() {
    return t("Aus / Anbieterstandard");
  },
  minimal: "Minimal",
  get low() {
    return t("Niedrig");
  },
  get medium() {
    return t("Mittel");
  },
  get high() {
    return t("Hoch");
  },
  get xhigh() {
    return t("Sehr hoch");
  },
  max: "Maximum",
};
function AddProvider({
  providers,
  onClose,
  onConnected,
}: {
  providers: InferenceProviderView[];
  onClose: () => void;
  onConnected: (id: string) => void;
}) {
  const [custom, setCustom] = useState(false),
    [name, setName] = useState(""),
    [baseUrl, setBaseUrl] = useState(""),
    [protocol, setProtocol] = useState("openai-completions"),
    [key, setKey] = useState(""),
    [noAuth, setNoAuth] = useState(false),
    [auth, setAuth] = useState<InferenceProviderView | null>(null);
  const a = useAction();
  return (
    <Sheet
      title={t("Modellanbieter hinzuf\u00FCgen")}
      help={{
        label: t("Hilfe"),
        content: (
          <p>
            {t(
              "Verbinde einen Anbieter oder eine eigene API-Adresse. Zugangsdaten werden auf deinem Server gespeichert.",
            )}
          </p>
        ),
      }}
      onClose={onClose}
    >
      {!custom ? (
        <>
          <div className="api-catalog">
            {providers
              .filter((p) => !p.connected && !p.custom)
              .map((p) => (
                <button key={p.id} onClick={() => setAuth(p)}>
                  <Cpu size={21} />
                  <span>
                    <strong>{p.name}</strong>
                    <small>
                      {p.authMethods
                        .map((m) =>
                          m.type === "api_key"
                            ? t("API-Schl\u00FCssel")
                            : t("Konto-Anmeldung"),
                        )
                        .join(" · ")}
                    </small>
                  </span>
                  <Plus size={18} />
                </button>
              ))}
            <button onClick={() => setCustom(true)}>
              <Plus size={21} />
              <span>
                <strong>{t("Eigener Anbieter")}</strong>
                <small>
                  {t(
                    "Zum Beispiel ein Gateway oder eine kompatible Modell-API",
                  )}
                </small>
              </span>
            </button>
          </div>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void a.run(async () => {
              const id = "custom-" + crypto.randomUUID().slice(0, 12);
              await control("providers", {
                id,
                name,
                baseUrl,
                api: protocol,
                apiKey: key,
                noAuth,
              });
              setKey("");
              onConnected(id);
              onClose();
            });
          }}
        >
          <Field label={t("Anbietername")}>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Field
            label={t("API-Basisadresse")}
            hint={t(
              "Vollst\u00E4ndige Adresse einschlie\u00DFlich des API-Pfads, zum Beispiel https://anbieter.de/v1.",
            )}
          >
            <input
              type="url"
              required
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
            />
          </Field>
          <Field label={t("API-Protokoll")}>
            <select
              value={protocol}
              onChange={(e) => setProtocol(e.target.value)}
            >
              <option value="openai-completions">
                OpenAI Chat Completions
              </option>
              <option value="openai-responses">OpenAI Responses</option>
              <option value="anthropic-messages">Anthropic Messages</option>
              <option value="google-generative-ai">Google Generative AI</option>
            </select>
          </Field>
          <label className="toggle-row">
            <span>{t("API ben\u00F6tigt keinen Schl\u00FCssel")}</span>
            <input
              type="checkbox"
              checked={noAuth}
              onChange={(e) => setNoAuth(e.target.checked)}
            />
          </label>
          {!noAuth ? (
            <Field label={t("API-Schl\u00FCssel")}>
              <input
                required
                type="password"
                autoComplete="off"
                value={key}
                onChange={(e) => setKey(e.target.value)}
              />
            </Field>
          ) : null}
          <ErrorBox error={a.error} />
          <Button busy={a.busy}>{t("Anbieter hinzuf\u00FCgen")}</Button>
        </form>
      )}
      {auth ? (
        <ProviderAuth
          provider={auth}
          onClose={() => setAuth(null)}
          onDone={() => {
            onConnected(auth.id);
            onClose();
          }}
        />
      ) : null}
    </Sheet>
  );
}
export function Models({ onClose }: { onClose: () => void }) {
  const [data, setData] = useState<Catalog | null>(null),
    [primary, setPrimary] = useState<ServerInferenceSettings | null>(null),
    [provider, setProvider] = useState(""),
    [model, setModel] = useState(""),
    [reason, setReason] = useState<PiReasoningLevel>("medium"),
    [adding, setAdding] = useState(false),
    [auth, setAuth] = useState<InferenceProviderView | null>(null),
    [remove, setRemove] = useState(false),
    [query, setQuery] = useState(""),
    [scope, setScope] = useState("ready"),
    [editing, setEditing] = useState<"primary" | "fallback" | null>(null),
    [managing, setManaging] = useState(false);
  const epoch = useRef(0);
  const a = useAction();
  const load = async (id: string) => {
    const ticket = ++epoch.current;
    const d = await request<Catalog>(
      "/api/v0/model-control?provider=" + encodeURIComponent(id),
    );
    if (ticket !== epoch.current) return;
    setData(d);
    return d;
  };
  const selectProvider = (id: string) => {
    setProvider(id);
    setModel("");
    setQuery("");
    setScope("ready");
    setData((old) =>
      old ? { ...old, models: [], checking: false, checkError: null } : null,
    );
    void a.run(async () => {
      const d = await load(id);
      if (
        d?.providers.find((p) => p.id === id)?.connected &&
        !d.models.some((m) => m.check)
      ) {
        await control("discover", { providerId: id });
        await load(id);
      }
    });
  };
  useEffect(() => {
    void a.run(async () => {
      const saved = (await api().serverSettings()).inference;
      setPrimary(saved);
      setProvider(saved.providerId);
      setModel(saved.modelId);
      setReason(saved.reasoning);
      const d = await load(saved.providerId);
      if (d && !d.models.some((m) => m.check)) {
        await control("discover", { providerId: saved.providerId });
        await load(saved.providerId);
      }
    });
    return () => {
      epoch.current++;
    };
  }, []);
  useEffect(() => {
    if (!data?.checking) return;
    const timer = setInterval(() => {
      void load(provider).catch(() => {});
    }, 1800);
    return () => clearInterval(timer);
  }, [data?.checking, provider]);
  const current = data?.providers.find((p) => p.id === provider),
    selected = data?.models.find((m) => m.modelId === model);
  const selection = (): ServerInferenceSettings => ({
    providerId: provider,
    modelId: model,
    reasoning: reason,
  });
  const shown = (data?.models ?? [])
    .filter(
      (m) =>
        (scope === "all" ||
          (scope === "recent" && m.recent) ||
          (scope === "ready" && m.check?.status === "ready")) &&
        `${m.name} ${m.modelId}`.toLowerCase().includes(query.toLowerCase()),
    )
    .sort((a, b) =>
      b.modelId.localeCompare(a.modelId, undefined, { numeric: true }),
    );
  const chosenExists = shown.some((m) => m.modelId === model);
  const saveFallbacks = (fallbacks: ServerInferenceSettings[]) =>
    void a.run(async () => {
      await control("fallbacks", { fallbacks });
      await load(provider);
      toast(t("Ersatzreihenfolge auf dem Server gespeichert."));
    });
  return (
    <SettingsPage
      contained={false}
      className="models-page"
      title={t("Modell & Anbieter")}
      help={{
        label: t("Hilfe"),
        content: (
          <>
            <p>{t("F\u00FCr alle Agenten auf deinem Server.")}</p>
            <p className="subtle">
              {t(
                "Bei Ausfall des Hauptmodells in dieser Reihenfolge verwenden.",
              )}
            </p>
            <p className="subtle">
              {t(
                "Nur von dir eingerichtete Modelle. Der Ersatzanbieter erh\u00E4lt dabei die Inhalte der Anfrage.",
              )}
            </p>
          </>
        ),
      }}
      onClose={onClose}
    >
      <div className="model-overview">
        <section
          className="model-primary"
          aria-labelledby="model-primary-title"
        >
          <div className="model-identity">
            <h3 id="model-primary-title">{t("Hauptmodell")}</h3>
            <strong className="model-name">
              {data?.models.find(
                (m) =>
                  m.providerId === primary?.providerId &&
                  m.modelId === primary?.modelId,
              )?.name ||
                primary?.modelId ||
                t("Modell wird geladen …")}
            </strong>
          </div>
          <dl className="model-meta">
            <div>
              <dt>{t("Anbieter")}</dt>
              <dd>
                {data?.providers.find((p) => p.id === primary?.providerId)
                  ?.name ||
                  primary?.providerId ||
                  "…"}
              </dd>
            </div>
            <div>
              <dt>{t("Denktiefe")}</dt>
              <dd>{primary ? levels[primary.reasoning] : "…"}</dd>
            </div>
          </dl>
          <div className="model-actions">
            <Button
              disabled={!primary || a.busy}
              onClick={() => {
                if (primary) {
                  setProvider(primary.providerId);
                  setModel(primary.modelId);
                  setReason(primary.reasoning);
                  void a.run(() => load(primary.providerId));
                }
                setEditing("primary");
              }}
            >
              <span>{t("Modell wechseln")}</span>
            </Button>
            <Button variant="secondary" onClick={() => setManaging(true)}>
              <span>{t("Anbieter verwalten")}</span>
            </Button>
          </div>
        </section>
        <section
          className="model-fallbacks"
          aria-labelledby="model-fallbacks-title"
        >
          <header className="model-fallbacks-heading">
            <h3 id="model-fallbacks-title">{t("Ersatzmodelle")}</h3>
            <IconButton
              className="model-add-fallback"
              label={t("Ersatzmodell hinzufügen")}
              disabled={a.busy || !primary}
              onClick={() => setEditing("fallback")}
            >
              <Plus size={22} />
            </IconButton>
          </header>
          {!data?.fallbacks.length ? (
            <p className="model-fallbacks-empty">
              {t("Keine Ersatzmodelle eingerichtet.")}
            </p>
          ) : (
            <ol className="fallback-list">
              {data.fallbacks.map((f, i) => (
                <li key={f.providerId + "/" + f.modelId}>
                  <div className="fallback-identity">
                    <strong>{f.modelId}</strong>
                    <small>
                      {f.providerId} · {levels[f.reasoning]}
                    </small>
                  </div>
                  <div className="actions">
                    <IconButton
                      label={t("{n0} nach oben", { n0: f.modelId })}
                      disabled={i === 0 || a.busy}
                      onClick={() => {
                        const list = [...data.fallbacks];
                        [list[i - 1], list[i]] = [list[i], list[i - 1]];
                        saveFallbacks(list);
                      }}
                    >
                      <ArrowUp size={18} />
                    </IconButton>
                    <IconButton
                      label={t("{n0} nach unten", { n0: f.modelId })}
                      disabled={i === data.fallbacks.length - 1 || a.busy}
                      onClick={() => {
                        const list = [...data.fallbacks];
                        [list[i + 1], list[i]] = [list[i], list[i + 1]];
                        saveFallbacks(list);
                      }}
                    >
                      <ArrowDown size={18} />
                    </IconButton>
                    <IconButton
                      label={t("{n0} entfernen", { n0: f.modelId })}
                      disabled={a.busy}
                      onClick={() =>
                        saveFallbacks(
                          data.fallbacks.filter((_, index) => index !== i),
                        )
                      }
                    >
                      <Trash2 size={18} />
                    </IconButton>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
      <ErrorBox error={a.error} />
      {editing ? (
        <Sheet
          title={
            editing === "primary"
              ? t("Hauptmodell w\u00E4hlen")
              : t("Ersatzmodell w\u00E4hlen")
          }
          onClose={() => setEditing(null)}
          footer={
            current?.connected && data ? (
              <SearchDock
                label={t("Modelle suchen")}
                placeholder={t("Modellname suchen")}
                value={query}
                onChange={setQuery}
              />
            ) : null
          }
        >
          <Section title={t("Passendes Modell ausw\u00E4hlen")}>
            <div className="actions wrap">
              <Button variant="secondary" onClick={() => setAdding(true)}>
                <Plus size={18} />
                {t("Anbieter hinzuf\u00FCgen")}
              </Button>
              <IconButton
                label={t("Modelle neu pr\u00FCfen")}
                disabled={a.busy || !current?.connected || data?.checking}
                onClick={() =>
                  void a.run(async () => {
                    await control("discover", { providerId: provider });
                    await load(provider);
                  })
                }
              >
                <RefreshCw size={19} />
              </IconButton>
            </div>
            <Field label={t("Anbieter")}>
              <select
                value={provider}
                disabled={!data || a.busy}
                onChange={(e) => selectProvider(e.target.value)}
              >
                {!data ? (
                  <option value={provider}>
                    {t("Anbieter werden geladen \u2026")}
                  </option>
                ) : null}
                {data?.providers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.connected ? " · " + t("Verbunden") : ""}
                  </option>
                ))}
              </select>
            </Field>
            {current?.connected ? (
              <div className="actions wrap">
                {!current.custom ? (
                  <Button variant="ghost" onClick={() => setAuth(current)}>
                    {t("Zugang \u00E4ndern")}
                  </Button>
                ) : null}
                <Button variant="ghost" onClick={() => setRemove(true)}>
                  {current.custom
                    ? t("Anbieter entfernen")
                    : t("Anbieter trennen")}
                </Button>
              </div>
            ) : current ? (
              <Button variant="secondary" onClick={() => setAuth(current)}>
                {t("Anbieter verbinden")}
              </Button>
            ) : null}
            {data?.checking ? (
              <p role="status">
                {t(
                  "Aktuelle Modelle werden mit deinem Zugang gepr\u00FCft \u2026 Bereits gepr\u00FCfte Modelle kannst du ausw\u00E4hlen.",
                )}
              </p>
            ) : null}
            <ErrorBox error={data?.checkError} />
            {current?.connected && data ? (
              <>
                <details className="model-advanced">
                  <summary>{t("Weitere Modelle suchen")}</summary>
                  <Field label={t("Modellliste")}>
                    <select
                      value={scope}
                      onChange={(e) => setScope(e.target.value)}
                    >
                      <option value="ready">{t("Gepr\u00FCft nutzbar")}</option>
                      <option value="recent">
                        {t("Aktuelle Modelle pr\u00FCfen")}
                      </option>
                      <option value="all">
                        {t("Gesamter Anbieter-Katalog")}
                      </option>
                    </select>
                  </Field>
                </details>
                <Field label={t("Modell")}>
                  <select
                    value={model}
                    onChange={(e) => {
                      setModel(e.target.value);
                      setReason(
                        data.models.find((m) => m.modelId === e.target.value)
                          ?.defaultReasoningLevel ?? "off",
                      );
                    }}
                  >
                    <option value="">{t("Modell w\u00E4hlen")}</option>
                    {!chosenExists && model ? (
                      <option value={model}>
                        {model}
                        {" " + t("\u00B7 bisherige Auswahl")}
                      </option>
                    ) : null}
                    {shown.map((m) => (
                      <option key={m.modelId} value={m.modelId}>
                        {m.name}
                        {m.check?.status === "ready"
                          ? " " + t("\u00B7 gepr\u00FCft")
                          : m.check?.status === "denied"
                            ? t(" \u00B7 nicht freigegeben")
                            : m.check?.status === "failed"
                              ? " " + t("\u00B7 Pr\u00FCfung fehlgeschlagen")
                              : " " + t("\u00B7 ungepr\u00FCft")}
                      </option>
                    ))}
                  </select>
                </Field>
                {!shown.length ? (
                  <p className="subtle">
                    {data.checking
                      ? t("Die Pr\u00FCfung l\u00E4uft.")
                      : t(
                          "In dieser Liste gibt es noch keine passenden Modelle. \u00DCber \u201EAktuelle Modelle pr\u00FCfen\u201C kannst du einzelne Eintr\u00E4ge ausw\u00E4hlen und testen.",
                        )}
                  </p>
                ) : null}
                {selected?.check ? (
                  <details className="model-check">
                    <summary>
                      {selected.check.status === "ready"
                        ? t("Verbindung erfolgreich gepr\u00FCft")
                        : t("Pr\u00FCfergebnis ansehen")}
                    </summary>
                    <Badge
                      tone={selected.check.status === "ready" ? "good" : "warn"}
                    >
                      {selected.check.status === "ready"
                        ? t("Nutzbar")
                        : t("Pr\u00FCfung erforderlich")}
                    </Badge>
                    <span>{selected.check.message}</span>
                    <small>
                      {new Date(selected.check.checkedAt).toLocaleString(
                        locale(),
                      )}
                    </small>
                  </details>
                ) : null}
                {selected?.reasoningLevels.length ? (
                  <Field label={t("Denktiefe")}>
                    <select
                      value={reason}
                      onChange={(e) =>
                        setReason(e.target.value as PiReasoningLevel)
                      }
                    >
                      {selected.reasoningLevels.map((r) => (
                        <option key={r} value={r}>
                          {levels[r]}
                        </option>
                      ))}
                    </select>
                  </Field>
                ) : null}
                <div className="actions wrap">
                  <Button
                    busy={a.busy}
                    disabled={
                      !selected ||
                      (editing === "fallback" &&
                        (data?.fallbacks.some(
                          (f) =>
                            f.providerId === provider && f.modelId === model,
                        ) ||
                          (primary?.providerId === provider &&
                            primary?.modelId === model)))
                    }
                    onClick={() =>
                      void a.run(async () => {
                        if (editing === "fallback") {
                          await control("fallbacks", {
                            fallbacks: [
                              ...(data?.fallbacks ?? []),
                              selection(),
                            ],
                          });
                          await load(provider);
                          toast(t("Ersatzmodell auf dem Server gespeichert."));
                        } else {
                          const saved =
                            await api().updateInferenceSettings(selection());
                          setPrimary(saved);
                          await refresh();
                          await load(provider);
                          toast(
                            t(
                              "Hauptmodell gepr\u00FCft und auf dem Server gespeichert.",
                            ),
                          );
                        }
                        setEditing(null);
                      })
                    }
                  >
                    {editing === "fallback"
                      ? t("Als Ersatzmodell speichern")
                      : t("Als Hauptmodell speichern")}
                  </Button>
                  <Button
                    variant="secondary"
                    busy={a.busy}
                    disabled={!selected}
                    onClick={() =>
                      void a.run(async () => {
                        const result = await control<{
                          status: string;
                          message: string;
                        }>("probe", selection());
                        await load(provider);
                        if (result.status !== "ready")
                          throw new Error(result.message);
                        toast(
                          t("Modellaufruf mit Werkzeugdefinition erfolgreich."),
                        );
                      })
                    }
                  >
                    {t("Auswahl testen")}
                  </Button>
                </div>
              </>
            ) : null}
          </Section>
        </Sheet>
      ) : null}
      {managing ? (
        <Sheet
          title={t("Anbieter verwalten")}
          help={{
            label: t("Hilfe"),
            content: (
              <>
                <p className="subtle">
                  {t(
                    "Die hier verbundenen Anbieter stehen f\u00FCr Haupt- und Ersatzmodelle zur Auswahl.",
                  )}
                </p>
              </>
            ),
          }}
          onClose={() => setManaging(false)}
        >
          <div className="provider-management">
            {data?.providers
              .filter((p) => p.connected)
              .map((p) => (
                <div key={p.id}>
                  <strong>{p.name}</strong>
                  <Badge tone="neutral">{t("Verbunden")}</Badge>
                  <div className="actions wrap">
                    {!p.custom ? (
                      <Button variant="secondary" onClick={() => setAuth(p)}>
                        {t("Zugang \u00E4ndern")}
                      </Button>
                    ) : null}
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setProvider(p.id);
                        setRemove(true);
                      }}
                    >
                      {t("Trennen")}
                    </Button>
                  </div>
                </div>
              ))}
          </div>
          <Button onClick={() => setAdding(true)}>
            <Plus size={18} />
            {t("Anbieter hinzuf\u00FCgen")}
          </Button>
        </Sheet>
      ) : null}
      {adding ? (
        <AddProvider
          providers={data?.providers ?? []}
          onClose={() => setAdding(false)}
          onConnected={selectProvider}
        />
      ) : null}
      {auth ? (
        <ProviderAuth
          provider={auth}
          onClose={() => setAuth(null)}
          onDone={() => selectProvider(auth.id)}
        />
      ) : null}
      {remove && current ? (
        <Confirm
          title={`${current.name} ${current.custom ? "entfernen" : "trennen"}?`}
          onCancel={() => setRemove(false)}
          onConfirm={async () => {
            if (
              primary?.providerId === provider ||
              data?.fallbacks.some((f) => f.providerId === provider)
            )
              throw new Error(
                t(
                  "W\u00E4hle zuerst ein anderes Hauptmodell und entferne diesen Anbieter aus der Ersatzreihenfolge.",
                ),
              );
            if (current.custom)
              await control("remove-provider", { providerId: provider });
            else await api().disconnectInferenceProvider(provider);
            setRemove(false);
            selectProvider(primary?.providerId || "openai");
          }}
        >
          {t("Dieser Modellzugang wird vom Server entfernt.")}
        </Confirm>
      ) : null}
    </SettingsPage>
  );
}
