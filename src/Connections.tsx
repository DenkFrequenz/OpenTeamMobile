import { pluginText } from "./locale";
import { statusLabel } from "./locale";
import { t } from "./locale";
import { useEffect, useState } from "react";
import { Plug, Plus, ExternalLink, RefreshCw, BookOpen } from "lucide-react";
import type {
  PluginSettingsView,
  PluginCatalogItemView,
  PluginConnectionView,
  PluginManagementView,
  PluginConfigurationView,
  PluginPrivateSkillView,
} from "@openteam/contracts";
import { api, useApp } from "./store";
import { openLink } from "./platform";
import { connectorCopy } from "./connector-copy";
import {
  Badge,
  Button,
  Confirm,
  Empty,
  ErrorBox,
  Field,
  SettingsPage,
  SearchDock,
  Section,
  Sheet,
  useAction,
} from "./ui";
type Values = Record<string, string | number | boolean>;
function parseMap(value: string): Record<string, string> {
  if (!value.trim()) return {};
  const data: unknown = JSON.parse(value);
  if (
    !data ||
    Array.isArray(data) ||
    typeof data !== "object" ||
    Object.values(data).some((v) => typeof v !== "string")
  )
    throw new Error(t("Bitte ein JSON-Objekt mit Textwerten eingeben."));
  return data as Record<string, string>;
}
function InstallPlugin({
  plugin,
  onClose,
  onDone,
}: {
  plugin: PluginCatalogItemView;
  onClose: () => void;
  onDone: () => void;
}) {
  const [values, setValues] = useState<Values>(
    Object.fromEntries(plugin.setupFields.map((f) => [f.key, f.default ?? ""])),
  );
  const a = useAction();
  return (
    <Sheet
      title={plugin.name}
      help={{
        label: t("Hilfe"),
        content: (
          <>
            <p className="subtle">
              {t(
                "Zugangsdaten werden an deinen OpenTeam-Server \u00FCbermittelt und dort f\u00FCr diesen Dienst gespeichert.",
              )}
            </p>
          </>
        ),
      }}
      onClose={onClose}
    >
      <p>{pluginText(plugin.description)}</p>
      {plugin.setup?.steps?.length ? (
        <ol>
          {plugin.setup.steps.map((v, i) => (
            <li key={i}>{pluginText(v)}</li>
          ))}
        </ol>
      ) : null}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void a.run(async () => {
            await api().installPlugin(plugin.key, values);
            onDone();
            onClose();
          });
        }}
      >
        {plugin.setupFields.map((f) => (
          <Field
            key={f.key}
            label={pluginText(f.label)}
            hint={f.helpText ? pluginText(f.helpText) : undefined}
          >
            {f.type === "boolean" ? (
              <input
                type="checkbox"
                checked={!!values[f.key]}
                onChange={(e) =>
                  setValues({ ...values, [f.key]: e.target.checked })
                }
              />
            ) : f.enum ? (
              <select
                value={String(values[f.key])}
                onChange={(e) =>
                  setValues({ ...values, [f.key]: e.target.value })
                }
              >
                {f.enum.map((v) => (
                  <option key={String(v)} value={String(v)}>
                    {String(v)}
                  </option>
                ))}
              </select>
            ) : (
              <input
                required={f.required}
                type={
                  f.secret
                    ? "password"
                    : f.type === "number" || f.type === "integer"
                      ? "number"
                      : "text"
                }
                autoComplete="off"
                placeholder={
                  f.placeholder ? pluginText(f.placeholder) : undefined
                }
                value={String(values[f.key] ?? "")}
                onChange={(e) =>
                  setValues({
                    ...values,
                    [f.key]:
                      f.type === "number" || f.type === "integer"
                        ? Number(e.target.value)
                        : e.target.value,
                  })
                }
              />
            )}
          </Field>
        ))}

        <ErrorBox error={a.error} />
        <Button busy={a.busy}>{t("Installieren")}</Button>
      </form>
    </Sheet>
  );
}
export function Configure({
  connection,
  onClose,
  onDone,
}: {
  connection: PluginConnectionView;
  onClose: () => void;
  onDone: () => void;
}) {
  const [config, setConfig] = useState<PluginConfigurationView | null>(null),
    [values, setValues] = useState<Values>({}),
    [secrets, setSecrets] = useState<Record<string, string>>({}),
    [callback, setCallback] = useState(""),
    [authorization, setAuthorization] = useState(
      connection.authorizationUrl ?? "",
    );
  const a = useAction();
  useEffect(() => {
    void a.run(async () => {
      const c = await api().pluginConfiguration(connection.id);
      setConfig(c);
      setValues(c.values);
    });
  }, [connection.id]);
  return (
    <Sheet title={connection.name} onClose={onClose}>
      <Badge tone={connection.status === "ready" ? "good" : "warn"}>
        {connection.status === "ready"
          ? t("Verbunden")
          : statusLabel(connection.status)}
      </Badge>
      <p>
        {connection.statusMessage ??
          t("Verbindung und Zugangsdaten verwalten.")}
      </p>
      {connection.accountDetails ? (
        <Section title={t("Verbundenes Konto")}>
          <dl className="account-details">
            <div><dt>{t("Anmeldemethode")}</dt><dd>{pluginText(connection.accountDetails.method)}</dd></div>
            {connection.accountDetails.verifiedIdentity ? <div><dt>{t("Bestätigtes Konto")}</dt><dd>{connection.accountDetails.verifiedIdentity}</dd></div> : null}
            {connection.accountDetails.verifiedDestination ? <div><dt>{t("Bestätigtes Ziel")}</dt><dd>{connection.accountDetails.verifiedDestination}</dd></div> : null}
            {connection.accountDetails.configuredTarget ? <div><dt>{t("Eingerichtetes Ziel")}</dt><dd>{connection.accountDetails.configuredTarget}</dd></div> : null}
          </dl>
          {connection.status === "ready" && connection.accountDetails.canCheck ? (
            <Button variant="secondary" busy={a.busy} onClick={() => void a.run(async () => {
              await api().checkPluginAccount(connection.id);
              onDone();
            })}>{t("Konto prüfen")}</Button>
          ) : null}
        </Section>
      ) : null}
      {connection.status === "needs_auth" || connection.status === "revoked" ? (
        <p role="status">{t("Bitte melde dich erneut beim Dienst an, um die Verbindung wiederherzustellen.")}</p>
      ) : null}
      <ErrorBox error={a.error} />
      {config ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void a.run(async () => {
              await api().savePluginConfiguration(connection.id, {
                values,
                secrets: Object.fromEntries(
                  Object.entries(secrets)
                    .filter(([, v]) => v)
                    .map(([k, v]) => [
                      k,
                      { action: "replace" as const, value: v },
                    ]),
                ),
                oauthCallbackMode: "server",
              });
              setSecrets({});
              const saved = await api().pluginConfiguration(connection.id);
              setConfig(saved);
              setValues(saved.values);
              onDone();
            });
          }}
        >
          {config.fields.map((f) => (
            <Field
              key={f.key}
              label={pluginText(f.label)}
              hint={
                f.secret && config.configuredSecrets.includes(f.key)
                  ? t(
                      "Bereits hinterlegt. Leer lassen, um den gespeicherten Wert zu behalten.",
                    )
                  : f.helpText
                    ? pluginText(f.helpText)
                    : undefined
              }
            >
              {f.type === "boolean" ? (
                <input
                  type="checkbox"
                  checked={!!values[f.key]}
                  onChange={(e) =>
                    setValues({ ...values, [f.key]: e.target.checked })
                  }
                />
              ) : (
                <input
                  type={
                    f.secret
                      ? "password"
                      : f.type === "number"
                        ? "number"
                        : "text"
                  }
                  autoComplete="off"
                  placeholder={f.secret && config.configuredSecrets.includes(f.key) ? t("Bereits gespeichert") : undefined}
                  value={String(
                    f.secret ? (secrets[f.key] ?? "") : (values[f.key] ?? ""),
                  )}
                  onChange={(e) =>
                    f.secret
                      ? setSecrets({ ...secrets, [f.key]: e.target.value })
                      : setValues({
                          ...values,
                          [f.key]:
                            f.type === "number"
                              ? Number(e.target.value)
                              : e.target.value,
                        })
                  }
                />
              )}
            </Field>
          ))}
          <Button busy={a.busy} variant="secondary">
            {t("Konfiguration speichern")}
          </Button>
        </form>
      ) : null}
      <div className="actions wrap">
        <Button
          busy={a.busy}
          disabled={!config}
          onClick={() =>
            void a.run(async () => {
              await api().savePluginConfiguration(connection.id, {
                  values,
                  secrets: Object.fromEntries(
                    Object.entries(secrets)
                      .filter(([, v]) => v)
                      .map(([k, v]) => [
                        k,
                        { action: "replace" as const, value: v },
                      ]),
                  ),
                  oauthCallbackMode: "server",
                });
              setSecrets({});
              if (connection.auth === "oauth") {
                const r = await api().authenticatePlugin(connection.id);
                setAuthorization(r.authorizationUrl);
                await openLink(r.authorizationUrl);
              } else await api().connectPlugin(connection.id);
              onDone();
            })
          }
        >
          {connection.auth === "oauth"
            ? t("Beim Dienst anmelden")
            : t("Verbinden")}
        </Button>
        <Button
          variant="secondary"
          busy={a.busy}
          onClick={() =>
            void a.run(async () => {
              await api().restartPluginConnection(connection.id);
              onDone();
            })
          }
        >
          {t("Neu verbinden")}
        </Button>
        <Button
          variant="ghost"
          onClick={() =>
            void a.run(async () => {
              await api().disconnectPlugin(connection.id);
              onDone();
              onClose();
            })
          }
        >
          {t("Trennen")}
        </Button>
      </div>
      {authorization ? (
        <Button variant="ghost" onClick={() => void openLink(authorization)}>
          <ExternalLink size={16} />
          {t("Anmeldeseite \u00F6ffnen")}
        </Button>
      ) : null}
      {config?.manualCallbackSupported ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void a.run(async () => {
              await api().finishManualPluginAuthentication(
                connection.id,
                callback,
              );
              setCallback("");
              onDone();
            });
          }}
        >
          <Field
            label={t("R\u00FCckgabeadresse der Anmeldung")}
            hint={t(
              "Nur falls die Anmeldung im Browser eine manuelle R\u00FCckgabe verlangt.",
            )}
          >
            <input
              type="url"
              value={callback}
              onChange={(e) => setCallback(e.target.value)}
            />
          </Field>
          <Button variant="secondary" disabled={!callback} busy={a.busy}>
            {t("Anmeldung abschlie\u00DFen")}
          </Button>
        </form>
      ) : null}
      <Section title={t("Verf\u00FCgbare Werkzeuge")}>
        {connection.tools.map((tool) => (
          <div className="tool-row" key={tool.name}>
            <strong>{tool.name}</strong>
            <p>{tool.description}</p>
            <small>
              {tool.risk === "read"
                ? t("Lesend")
                : tool.risk === "write"
                  ? t("Kann \u00C4nderungen vornehmen")
                  : t("Kann Daten l\u00F6schen")}
            </small>
          </div>
        ))}
      </Section>
    </Sheet>
  );
}
function AddMcp({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: () => void;
}) {
  const [name, setName] = useState(""),
    [mode, setMode] = useState("http"),
    [url, setUrl] = useState(""),
    [command, setCommand] = useState(""),
    [args, setArgs] = useState("[]"),
    [env, setEnv] = useState("{}"),
    [headers, setHeaders] = useState("{}"),
    [auth, setAuth] = useState<"none" | "token" | "oauth">("none");
  const a = useAction();
  return (
    <Sheet
      title={t("Eigenen MCP verbinden")}
      help={{
        label: t("Hilfe"),
        content: (
          <>
            <p className="subtle">
              {t(
                "Das Programm wird auf deinem Linux-Server ausgef\u00FChrt. Verwende nur MCP-Server, denen du vertraust.",
              )}
            </p>
          </>
        ),
      }}
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void a.run(async () => {
            const argv: unknown = JSON.parse(args);
            if (!Array.isArray(argv) || argv.some((x) => typeof x !== "string"))
              throw new Error(
                t("Argumente m\u00FCssen eine JSON-Liste mit Textwerten sein."),
              );
            await api().addCustomMcp({
              name: name.trim(),
              auth,
              ...(mode === "http"
                ? { url, headers: parseMap(headers) }
                : { command, args: argv as string[], env: parseMap(env) }),
            });
            onDone();
            onClose();
          });
        }}
      >
        <Field label="Name">
          <input
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <Field label={t("Verbindung")}>
          <select value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="http">{t("HTTP auf einem Server")}</option>
            <option value="stdio">
              {t("Programm auf dem OpenTeam-Server")}
            </option>
          </select>
        </Field>
        {mode === "http" ? (
          <>
            <Field label={t("MCP-Adresse")}>
              <input
                required
                type="url"
                placeholder="https://…/mcp"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
              />
            </Field>
            <Field label={t("HTTP-Header (JSON)")}>
              <textarea
                value={headers}
                onChange={(e) => setHeaders(e.target.value)}
                autoComplete="off"
                spellCheck={false}
              />
            </Field>
          </>
        ) : (
          <>
            <Field label={t("Programm")}>
              <input
                required
                value={command}
                onChange={(e) => setCommand(e.target.value)}
                placeholder="npx"
              />
            </Field>
            <Field label={t("Argumente (JSON-Liste)")}>
              <textarea
                value={args}
                onChange={(e) => setArgs(e.target.value)}
                spellCheck={false}
              />
            </Field>
            <Field label={t("Umgebungsvariablen (JSON)")}>
              <textarea
                value={env}
                onChange={(e) => setEnv(e.target.value)}
                autoComplete="off"
                spellCheck={false}
              />
            </Field>
          </>
        )}
        <Field label={t("Anmeldung")}>
          <select
            value={auth}
            onChange={(e) => setAuth(e.target.value as typeof auth)}
          >
            <option value="none">{t("Keine / eigene Header")}</option>
            <option value="token">Token</option>
            <option value="oauth">{t("OAuth im Browser")}</option>
          </select>
        </Field>
        <ErrorBox error={a.error} />
        <Button busy={a.busy}>{t("MCP hinzuf\u00FCgen")}</Button>
      </form>
    </Sheet>
  );
}
function SkillEditor({
  skill,
  onClose,
  onDone,
}: {
  skill?: PluginPrivateSkillView;
  onClose: () => void;
  onDone: () => void;
}) {
  const s = useApp(),
    [name, setName] = useState(skill?.name ?? ""),
    [description, setDescription] = useState(skill?.description ?? ""),
    [body, setBody] = useState(skill?.body ?? ""),
    [ids, setIds] = useState(skill?.enabledBotIds ?? []);
  const a = useAction();
  return (
    <Sheet
      title={skill ? t("Skill bearbeiten") : t("Neuer Skill")}
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void a.run(async () => {
            const duplicate = async () =>
              (await api().pluginManagement()).skills.some(
                (item) =>
                  item.id !== skill?.id &&
                  item.name.trim().toLocaleLowerCase() ===
                    name.trim().toLocaleLowerCase(),
              );
            const nameError = () =>
              new Error(
                t(
                  "Ein Skill mit diesem Namen existiert bereits. \u00D6ffne ihn zum Bearbeiten oder w\u00E4hle einen anderen Namen.",
                ),
              );
            if (await duplicate()) throw nameError();
            try {
              await api().savePluginSkill(skill?.id ?? null, {
                name: name.trim(),
                description,
                body,
                enabledBotIds: ids,
                ...(skill ? { files: skill.files } : {}),
              });
            } catch (error) {
              // Another client may have created the name after our first check.
              if (await duplicate().catch(() => false)) throw nameError();
              throw error;
            }
            onDone();
            onClose();
          });
        }}
      >
        <Field label="Name">
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <Field label={t("Kurzbeschreibung")}>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </Field>
        <Field label={t("Arbeitsanweisung (Markdown)")}>
          <textarea
            className="code-input"
            rows={12}
            required
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </Field>
        <Section title={t("F\u00FCr diese Agenten aktiv")}>
          <label className="toggle-row">
            <span>{t("Alle aktuellen und zuk\u00FCnftigen Agenten")}</span>
            <input
              type="checkbox"
              checked={ids.includes("*")}
              onChange={(e) => setIds(e.target.checked ? ["*"] : [])}
            />
          </label>
          {s.bootstrap?.bots.map((b) => (
            <label className="toggle-row" key={b.id}>
              <span>{b.name}</span>
              <input
                type="checkbox"
                checked={ids.includes("*") || ids.includes(b.id)}
                disabled={ids.includes("*")}
                onChange={(e) =>
                  setIds(
                    e.target.checked
                      ? [...ids, b.id]
                      : ids.filter((id) => id !== b.id),
                  )
                }
              />
            </label>
          ))}
        </Section>
        <ErrorBox error={a.error} />
        <Button busy={a.busy}>{t("Skill speichern")}</Button>
      </form>
    </Sheet>
  );
}
export function Connections({
  onBack,
  mode = "mcp",
}: {
  onBack: () => void;
  mode?: "mcp" | "skills";
}) {
  const [data, setData] = useState<PluginSettingsView | null>(null),
    [management, setManagement] = useState<PluginManagementView | null>(null),
    [q, setQ] = useState(""),
    [install, setInstall] = useState<PluginCatalogItemView | null>(null),
    [connection, setConnection] = useState<PluginConnectionView | null>(null),
    [mcp, setMcp] = useState(false),
    [skill, setSkill] = useState<PluginPrivateSkillView | "new" | null>(null),
    [remove, setRemove] = useState<{
      name: string;
      key: string;
      kind: "plugin" | "skill";
    } | null>(null);
  const a = useAction();
  const load = () =>
    a.run(async () => {
      const [d, m] = await Promise.all([
        api().pluginSettings(),
        api().pluginManagement(),
      ]);
      setData({
        ...d,
        catalog: d.catalog.map(connectorCopy),
        installs: d.installs.map(connectorCopy),
      });
      setConnection((current) =>
        current
          ? (d.installs
              .flatMap((p) => p.connections)
              .find((c) => c.id === current.id) ?? null)
          : null,
      );
      setManagement(m);
    });
  useEffect(() => {
    void load();
  }, []);
  return (
    <SettingsPage
      closeAsBack
      title={mode === "skills" ? t("Eigene Skills") : t("MCP & Konnektoren")}
      onClose={onBack}
      contained={false}
      className="connections-page"
      footer={
        mode === "mcp" ? (
          <SearchDock
            label={t("Dienste suchen")}
            placeholder={t("Kalender, Browser, Dateien \u2026")}
            value={q}
            onChange={setQ}
          />
        ) : null
      }
      help={{
        label: t("Hilfe"),
        content: (
          <p>
            {mode === "skills"
              ? t(
                  "Skills sind deine wiederverwendbaren Arbeitsanweisungen. Du entscheidest, welche Agenten sie verwenden. Die Nutzung des gemeinsamen Tresors ist bereits im System integriert.",
                )
              : t(
                  "Konnektoren geben deinem Team zus\u00E4tzliche Werkzeuge, etwa f\u00FCr Kalender oder E-Mail. Richte einen Dienst aus dem Katalog oder einen eigenen MCP-Server ein.",
                )}
          </p>
        ),
      }}
    >
      <div className="page-content">
        <ErrorBox error={a.error} />
        <div className="actions wrap">
          {mode === "mcp" ? (
            <Button variant="secondary" onClick={() => setMcp(true)}>
              <Plug size={18} />
              {t("Eigenen MCP verbinden")}
            </Button>
          ) : (
            <Button variant="secondary" onClick={() => setSkill("new")}>
              <BookOpen size={18} />
              {t("Skill erstellen")}
            </Button>
          )}
          <Button
            aria-label={t("Aktualisieren")}
            variant="ghost"
            onClick={() => void load()}
            busy={a.busy}
          >
            <RefreshCw size={18} />
          </Button>
        </div>
        {mode === "mcp" ? (
          <Section title={t("Eingerichtete Konnektoren")}>
            {data?.installs.length === 0 ? (
              <p className="subtle">{t("Noch keine Dienste installiert.")}</p>
            ) : null}
            {data?.installs.map((p) => (
              <article className="connection-card" key={p.id}>
                <div className="row-between">
                  <h3>{p.name}</h3>
                  <Badge tone={p.status === "installed" ? "good" : "bad"}>
                    {p.status === "installed" ? t("Installiert") : t("Fehler")}
                  </Badge>
                </div>
                <p>{p.description}</p>
                {p.connections.map((c) => (
                  <button
                    className="connection-row"
                    key={c.id}
                    onClick={() => setConnection(c)}
                  >
                    <span>
                      <strong>{c.name}</strong>
                      <small>{c.accountDetails?.verifiedIdentity || c.accountDetails?.verifiedDestination || c.alias || c.statusMessage}</small>
                    </span>
                    <Badge tone={c.status === "ready" ? "good" : "warn"}>
                      {c.status === "ready"
                        ? t("Verbunden")
                        : c.status === "needs_auth"
                          ? t("Anmelden")
                          : c.status === "disconnected"
                            ? t("Getrennt")
                            : statusLabel(c.status)}
                    </Badge>
                  </button>
                ))}
                <Button
                  variant="ghost"
                  onClick={() =>
                    setRemove({
                      name: p.name,
                      key: p.pluginKey,
                      kind: "plugin",
                    })
                  }
                >
                  {t("Deinstallieren")}
                </Button>
              </article>
            ))}
          </Section>
        ) : (
          <Section title={t("Deine Arbeitsanweisungen")}>
            {management?.skills.length === 0 ? (
              <Empty
                icon={<BookOpen />}
                title={t("Deine eigenen Abl\u00E4ufe")}
              >
                {t(
                  "Erstelle zum Beispiel eine Anleitung f\u00FCr Recherchen oder deinen bevorzugten Schreibstil.",
                )}
              </Empty>
            ) : null}
            {management?.skills.map((sk) => (
              <div className="connection-card" key={sk.id}>
                <h3>{sk.name}</h3>
                <p>{sk.description}</p>
                <div className="actions">
                  <Button variant="secondary" onClick={() => setSkill(sk)}>
                    {t("Bearbeiten")}
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() =>
                      setRemove({ name: sk.name, key: sk.id, kind: "skill" })
                    }
                  >
                    {t("L\u00F6schen")}
                  </Button>
                </div>
              </div>
            ))}
          </Section>
        )}
        {mode === "mcp" ? (
          <Section title={t("Katalog")}>
            {data?.catalog
              .filter(
                (p) =>
                  !p.installed &&
                  `${p.name} ${p.description}`
                    .toLowerCase()
                    .includes(q.toLowerCase()),
              )
              .map((p) => (
                <div className="catalog-row" key={p.key}>
                  <div>
                    <strong>{p.name}</strong>
                    <p>{p.description}</p>
                    <small>
                      {p.publisher} · {pluginText(p.category)}
                    </small>
                  </div>
                  <Button
                    aria-label={t("{n0} einrichten", { n0: p.name })}
                    variant="secondary"
                    onClick={() => setInstall(p)}
                  >
                    <Plus size={16} />
                  </Button>
                </div>
              ))}
          </Section>
        ) : null}
      </div>
      {install ? (
        <InstallPlugin
          plugin={install}
          onClose={() => setInstall(null)}
          onDone={() => void load()}
        />
      ) : null}
      {connection ? (
        <Configure
          connection={connection}
          onClose={() => setConnection(null)}
          onDone={() => void load()}
        />
      ) : null}
      {mcp ? (
        <AddMcp onClose={() => setMcp(false)} onDone={() => void load()} />
      ) : null}
      {skill ? (
        <SkillEditor
          skill={skill === "new" ? undefined : skill}
          onClose={() => setSkill(null)}
          onDone={() => void load()}
        />
      ) : null}
      {remove ? (
        <Confirm
          title={t("{n0} entfernen?", { n0: remove.name })}
          onCancel={() => setRemove(null)}
          onConfirm={async () => {
            if (remove.kind === "plugin")
              await api().uninstallPlugin(remove.key);
            else await api().deletePluginSkill(remove.key);
            setRemove(null);
            void load();
          }}
        >
          {t(
            "Die Verbindung oder Arbeitsanweisung wird auf deinem Server entfernt.",
          )}
        </Confirm>
      ) : null}
    </SettingsPage>
  );
}
