import { t, statusLabel } from "./locale";
import { useEffect, useRef, useState } from "react";
import {
  CreditCard,
  KeyRound,
  LockKeyhole,
  Plus,
  Eye,
  EyeOff,
  Trash2,
  ChevronRight,
  Mail,
  Plug,
  RefreshCw,
} from "lucide-react";
import { api, request, toast } from "./store";
import { Configure } from "./Connections";
import { accountMatches, vaultAccounts, type VaultAccount } from "./vault-accounts";
import {
  Badge,
  Button,
  Confirm,
  Empty,
  ErrorBox,
  Field,
  IconButton,
  Sheet,
  SettingsPage,
  SearchDock,
  useAction,
} from "./ui";
import { ApiFields } from "./ApiFields";
import { TotpCode, TotpFields } from "./Totp";
type Kind = "login" | "card" | "api";
export type Entry = {
  id: string;
  revision: number;
  kind: Kind;
  label: string;
  enabled: boolean;
  hint: string;
  updatedAt: string;
  fields?: Record<string, string>;
  service?: string;
  baseUrl?: string;
  description?: string;
  configured?: boolean;
  totpEnabled?: boolean;
};
const names = {
  get login() {
    return t("Zugang");
  },
  get card() {
    return t("Zahlungskarte");
  },
  get api() {
    return t("API-Verbindung");
  },
};
const icons = { login: KeyRound, card: CreditCard, api: LockKeyhole };
const definitions: Record<Kind, Array<[string, string, boolean?]>> = {
  login: [
    ["url", "Webadresse"],
    ["username", "Benutzername"],
    ["password", "Passwort", true],
  ],
  card: [
    ["holder", "Karteninhaber"],
    ["number", "Kartennummer", true],
    ["month", "Gültig bis – Monat"],
    ["year", "Gültig bis – Jahr"],
    ["cvc", "CVC/CVV (optional)", true],
  ],
  api: [["key", "API-Schlüssel", true]],
};
export function CredentialEditor({
  entry,
  kind,
  onClose,
  onDone,
  service,
}: {
  entry?: Entry;
  kind: Kind;
  onClose: () => void;
  onDone: () => void;
  service?: string;
}) {
  const [label, setLabel] = useState(
      entry?.label ?? (service === "2captcha" ? "2Captcha" : ""),
    ),
    [enabled, setEnabled] = useState(entry?.enabled ?? true);
  const [fields, setFields] = useState<Record<string, string>>(
      kind === "api" ? { service: service ?? "custom" } : {},
    ),
    [show, setShow] = useState(false),
    [ready, setReady] = useState(!entry),
    [remove, setRemove] = useState(false);
  const a = useAction();
  useEffect(() => {
    let active = true;
    if (entry)
      void a.run(async () => {
        const result = await request<Entry>(
          "/api/v0/private-vault/" + entry.id + "/reveal",
          { method: "POST" },
        );
        if (active) {
          setFields(result.fields!);
          setReady(true);
        }
      });
    const conceal = () => {
      if (document.visibilityState !== "visible") setShow(false);
    };
    document.addEventListener("visibilitychange", conceal);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", conceal);
    };
  }, [entry?.id]);
  return (
    <Sheet
      title={
        entry
          ? t("{kind} bearbeiten", { kind: names[kind] })
          : t("{kind} hinzufügen", { kind: names[kind] })
      }
      onClose={onClose}
      help={{
        label: t("Hilfe"),
        content: (
          <>
            <p>
              {t(
                "Alle Agenten d\u00FCrfen diesen Eintrag f\u00FCr deine Auftr\u00E4ge verwenden. \u00C4nderungen gelten f\u00FCr neu gestartete Arbeitsprozesse.",
              )}
            </p>
            {kind === "login" ? (
              <p className="subtle">
                {t(
                  "Der Schl\u00FCssel wird verschl\u00FCsselt gespeichert. Freigegebene Agenten k\u00F6nnen damit die Anmeldung abschlie\u00DFen. SMS, E-Mail, Passkeys und Push-Freigaben werden weiterhin \u00FCber den jeweiligen zweiten Kanal best\u00E4tigt.",
                )}
              </p>
            ) : null}
            {kind === "card" ? (
              <p className="subtle">
                {t(
                  "Die CVC/CVV ist freiwillig und wird verschlüsselt gespeichert. Leere das Feld und speichere, um sie zu entfernen. Eine gespeicherte Karte erteilt keinen Zahlungsauftrag.",
                )}
              </p>
            ) : null}
          </>
        ),
      }}
    >
      {!ready ? <ErrorBox error={a.error} /> : null}
      {ready ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void a.run(async () => {
              await request(
                "/api/v0/private-vault" + (entry ? "/" + entry.id : ""),
                {
                  method: entry ? "PUT" : "POST",
                  body: JSON.stringify({
                    kind,
                    label,
                    enabled,
                    fields,
                    revision: entry?.revision,
                  }),
                },
              );
              onDone();
              onClose();
              toast(
                kind === "api"
                  ? t("API-Verbindung auf deinem Server gespeichert.")
                  : t("Im gemeinsamen Tresor auf deinem Server gespeichert."),
              );
            });
          }}
        >
          <Field label={t("Bezeichnung")}>
            <input
              required
              maxLength={120}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={
                kind === "card"
                  ? t("Meine Reisekarte")
                  : kind === "login"
                    ? t("Zum Beispiel Reiseportal")
                    : t("Name des Dienstes")
              }
            />
          </Field>
          {kind === "api" ? (
            <ApiFields fields={fields} setFields={setFields} show={show} />
          ) : (
            definitions[kind].map(([key, title, secret]) => (
              <Field key={key} label={t(title)}>
                <input
                  required={key !== "cvc"}
                  autoComplete="off"
                  spellCheck={false}
                  autoCapitalize="none"
                  type={
                    secret && !show
                      ? "password"
                      : key === "url"
                        ? "url"
                        : "text"
                  }
                  inputMode={
                    ["number", "month", "year", "cvc"].includes(key)
                      ? "numeric"
                      : undefined
                  }
                  value={fields[key] ?? ""}
                  onChange={(e) =>
                    setFields({ ...fields, [key]: e.target.value })
                  }
                  pattern={key === "cvc" ? "[0-9]{3,4}" : undefined}
                  maxLength={
                    key === "year" || key === "cvc"
                      ? 4
                      : key === "month"
                        ? 2
                        : 4096
                  }
                />
              </Field>
            ))
          )}
          {kind === "login" ? (
            <TotpFields fields={fields} setFields={setFields} show={show} />
          ) : null}
          <Button type="button" variant="ghost" onClick={() => setShow(!show)}>
            {show ? <EyeOff size={18} /> : <Eye size={18} />}{" "}
            {show ? t("Werte verbergen") : t("Werte anzeigen")}
          </Button>
          {kind === "login" && entry?.totpEnabled ? (
            <TotpCode id={entry.id} />
          ) : null}

          <label className="vault-share">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
            />
            <span>
              <strong>{t("F\u00FCr meine Agenten freigeben")}</strong>
            </span>
          </label>
          <ErrorBox error={a.error} />
          <div className="actions wrap">
            <Button busy={a.busy}>{t("Auf dem Server speichern")}</Button>
            {entry ? (
              <Button
                type="button"
                variant="danger"
                disabled={a.busy}
                onClick={() => setRemove(true)}
              >
                <Trash2 size={17} />
                {t("L\u00F6schen")}
              </Button>
            ) : null}
          </div>
          {entry && kind === "api" ? (
            <Button
              type="button"
              variant="secondary"
              busy={a.busy}
              onClick={() =>
                void a.run(async () => {
                  const result = await request<{
                    ok: boolean;
                    message: string;
                  }>("/api/v0/private-vault/" + entry.id + "/check", {
                    method: "POST",
                  });
                  if (!result.ok) throw new Error(result.message);
                  toast(result.message);
                })
              }
            >
              {t("Gespeicherte Verbindung pr\u00FCfen")}
            </Button>
          ) : null}
        </form>
      ) : (
        <p className="subtle">
          {t("Eintrag wird sicher vom Server geladen \u2026")}
        </p>
      )}
      {remove && entry ? (
        <Confirm
          title={
            kind === "api"
              ? t("API-Verbindung l\u00F6schen?")
              : t("Tresoreintrag l\u00F6schen?")
          }
          confirmLabel={t("Endg\u00FCltig l\u00F6schen")}
          onCancel={() => setRemove(false)}
          onConfirm={async () => {
            await request("/api/v0/private-vault/" + entry.id, {
              method: "DELETE",
              body: JSON.stringify({ revision: entry.revision }),
            });
            onDone();
            onClose();
            toast(
              kind === "api"
                ? t("API-Verbindung gel\u00F6scht.")
                : t("Tresoreintrag gel\u00F6scht."),
            );
          }}
        >
          „{entry.label}
          {t(
            "\u201C wird endg\u00FCltig vom Server entfernt. Bereits verwendete Zugangsdaten bei einem Anbieter werden dadurch nicht ge\u00E4ndert.",
          )}
        </Confirm>
      ) : null}
    </Sheet>
  );
}
export function Vault({ onClose }: { onClose: () => void }) {
  const [entries, setEntries] = useState<Entry[]>([]),
    [query, setQuery] = useState(""),
    [edit, setEdit] = useState<Entry | null>(null),
    [create, setCreate] = useState<Kind | null>(null),
    [service, setService] = useState("custom"),
    [accounts, setAccounts] = useState<VaultAccount[]>([]),
    [account, setAccount] = useState<VaultAccount | null>(null);
  const a = useAction();
  const b = useAction();
  const generation = useRef(0);
  const load = () => {
    const revision = ++generation.current;
    void a.run(async () => {
      const result = await request<{ entries: Entry[] }>("/api/v0/private-vault");
      if (revision === generation.current) setEntries(result.entries);
    });
    void b.run(async () => {
      const result = vaultAccounts(await api().pluginSettings());
      if (revision !== generation.current) return;
      setAccounts(result);
      setAccount(current => current ? result.find(value => value.id === current.id) ?? null : null);
    });
  };
  useEffect(() => {
    load();
    const refresh = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", refresh);
    const timer = setInterval(refresh, 15000);
    return () => {
      generation.current++;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  const visible = entries.filter(
    (e) =>
      e.kind !== "api" &&
      (e.label + " " + e.hint)
        .toLocaleLowerCase("de")
        .includes(query.toLocaleLowerCase("de")),
  );
  const visibleAccounts = accounts.filter(value => accountMatches(value, query));
  return (
    <SettingsPage
      contained={false}
      className="vault-page"
      title={t("Gemeinsamer Tresor")}
      onClose={onClose}
      footer={
        <SearchDock
          label={t("Tresor durchsuchen")}
          placeholder={t("Eintrag suchen")}
          value={query}
          onChange={setQuery}
        />
      }
      help={{
        label: `${t("Hilfe")} – ${t("Gemeinsamer Tresor")}`,
        content: (
          <>
            <p>
              {t(
                "Manuell hinterlegte Passwörter, 2FA-Codes und Zahlungskarten werden verschlüsselt auf deinem Server gespeichert. Bereits eingerichtete Dienstkonten erscheinen hier ebenfalls und öffnen direkt ihre Kontoeinstellungen.",
              )}
            </p>
            <p>
              {t(
                "Freigegebene Werte werden den Arbeitsprozessen deiner Agenten bereitgestellt. Verwende nur Zugänge, die dein Team für dich benutzen darf.",
              )}
            </p>
          </>
        ),
      }}
    >
      <div className="vault-create settings-list">
        {["login", "card"].map((value) => {
          const kind = value as Kind,
            Icon = icons[kind];
          return (
            <button
              className="setting-row"
              key={kind}
              onClick={() => setCreate(kind)}
            >
              <span className="setting-icon">
                <Icon size={21} />
              </span>
              <span className="setting-label">{names[kind]}</span>
              <Plus className="setting-chevron" size={18} />
            </button>
          );
        })}
      </div>
      <div className="actions">
        <Button variant="ghost" onClick={load} busy={a.busy || b.busy}>
          <RefreshCw size={18} />{t("Aktualisieren")}
        </Button>
      </div>
      <ErrorBox error={a.error} />
      <ErrorBox error={b.error ? t("Dienstkonten konnten nicht geladen werden: {error}", { error: b.error }) : null} />
      {!visible.length && !visibleAccounts.length && !a.busy && !b.busy && !a.error && !b.error ? (
        <Empty
          icon={<LockKeyhole />}
          title={
            query
              ? t("Keine passenden Eintr\u00E4ge")
              : t("Dein Tresor ist bereit")
          }
        >
          {t(
            "Lege einen Zugang oder eine Zahlungskarte an. API-Dienste verwaltest du unter \u201EAPIs & Verbindungen\u201C.",
          )}
        </Empty>
      ) : null}
      <div className={`vault-list ${visible.length || visibleAccounts.length ? "settings-list" : ""}`}>
        {visible.map((entry) => {
          const Icon = icons[entry.kind];
          return (
            <button
              className="vault-row"
              key={entry.id}
              onClick={() => setEdit(entry)}
            >
              <span className="vault-icon">
                <Icon size={22} />
              </span>
              <span className="vault-row-copy">
                <strong>{entry.label}</strong>
                <small>{entry.hint || names[entry.kind]}</small>
                <Badge tone={entry.enabled ? "good" : "neutral"}>
                  {entry.enabled
                    ? t("F\u00FCr Agenten freigegeben")
                    : t("Nur im Tresor")}
                </Badge>
                {entry.totpEnabled ? (
                  <Badge tone="neutral">{t("2FA eingerichtet")}</Badge>
                ) : null}
              </span>
              <ChevronRight size={18} />
            </button>
          );
        })}
        {visibleAccounts.map(value => {
          const connection = value.connection;
          const Icon = connection.pluginKey === "email" ? Mail : Plug;
          return (
            <button className="vault-row vault-account-row" key={`account:${value.id}`} onClick={() => setAccount(value)}>
              <span className="vault-icon"><Icon size={22} /></span>
              <span className="vault-row-copy">
                <strong>{connection.name}</strong>
                <small>{value.identity || value.service}</small>
                <Badge tone={connection.status === "ready" ? "good" : "neutral"}>
                  {connection.status === "ready" ? t("Verbunden") : statusLabel(connection.status)}
                </Badge>
                <small>{t("Gespeichertes Dienstkonto")}</small>
              </span>
              <ChevronRight size={18} />
            </button>
          );
        })}
      </div>
      {create ? (
        <CredentialEditor
          kind={create}
          onClose={() => setCreate(null)}
          onDone={load}
        />
      ) : edit ? (
        <CredentialEditor
          entry={edit}
          kind={edit.kind}
          onClose={() => setEdit(null)}
          onDone={load}
        />
      ) : null}
      {account ? <Configure connection={account.connection} onClose={() => setAccount(null)} onDone={load} /> : null}
    </SettingsPage>
  );
}
