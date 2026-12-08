import { t } from "./locale";
import { Plus, Trash2 } from "lucide-react";
import { Button, Field, IconButton } from "./ui";
export function ApiFields({
  fields,
  setFields,
  show,
}: {
  fields: Record<string, string>;
  setFields: (value: Record<string, string>) => void;
  show: boolean;
}) {
  const change = (name: string, value: string) =>
    setFields({ ...fields, [name]: value });
  const fixed = fields.service === "2captcha",
    auth = fields.authType || "bearer";
  let headers: Array<{
    name: string;
    value: string;
  }> = [];
  try {
    const value = JSON.parse(fields.headers || "{}");
    headers = Array.isArray(value)
      ? value
      : Object.entries(value).map(([name, value]) => ({
          name,
          value: String(value),
        }));
  } catch {}
  const updateHeaders = (rows: typeof headers) =>
    change("headers", JSON.stringify(rows));
  return (
    <>
      {fixed ? (
        <div className="api-endpoint">
          <strong>2Captcha</strong>
          <span>https://api.2captcha.com</span>
          <small>
            {t(
              "Adresse und Anmeldung werden durch die integrierte Anbindung vorgegeben.",
            )}
          </small>
        </div>
      ) : (
        <>
          <Field
            label={t("API-Basisadresse")}
            hint={t(
              "Vollst\u00E4ndige Adresse einschlie\u00DFlich Port und Basispfad, z. B. https://api.example.com/v1 oder http://192.168.1.20:8080/api.",
            )}
          >
            <input
              type="url"
              required
              value={fields.baseUrl || ""}
              onChange={(e) => change("baseUrl", e.target.value)}
              placeholder="https://api.example.com/v1"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
            />
          </Field>
          {fields.baseUrl?.startsWith("http:") ? (
            <p className="subtle">
              {t(
                "Diese Adresse verwendet unverschl\u00FCsseltes HTTP zwischen deinem Server und dem API-Dienst.",
              )}
            </p>
          ) : null}
          <Field label={t("Authentifizierung")}>
            <select
              value={auth}
              onChange={(e) => change("authType", e.target.value)}
            >
              <option value="bearer">{t("Bearer-Token")}</option>
              <option value="header">
                {t("API-Schl\u00FCssel in einem Header")}
              </option>
              <option value="query">
                {t("API-Schl\u00FCssel als URL-Parameter")}
              </option>
              <option value="basic">
                {t("Benutzername und Passwort (Basic Auth)")}
              </option>
              <option value="none">{t("Ohne Anmeldung")}</option>
            </select>
          </Field>
          {auth === "basic" ? (
            <Field label={t("API-Benutzername")}>
              <input
                required
                autoComplete="off"
                value={fields.username || ""}
                onChange={(e) => change("username", e.target.value)}
              />
            </Field>
          ) : null}
          {auth === "header" || auth === "query" ? (
            <Field
              label={
                auth === "header"
                  ? t("Name des Schl\u00FCssel-Headers")
                  : t("Name des Schl\u00FCssel-Parameters")
              }
            >
              <input
                required
                value={fields.authName || ""}
                placeholder={auth === "header" ? "X-API-Key" : "api_key"}
                onChange={(e) => change("authName", e.target.value)}
                autoCapitalize="none"
                spellCheck={false}
              />
            </Field>
          ) : null}
        </>
      )}
      {fixed || auth !== "none" ? (
        <Field
          label={
            auth === "basic" && !fixed
              ? "API-Passwort"
              : t("API-Schl\u00FCssel")
          }
        >
          <input
            required
            type={show ? "text" : "password"}
            autoComplete="off"
            spellCheck={false}
            autoCapitalize="none"
            value={fields.key || ""}
            onChange={(e) => change("key", e.target.value)}
          />
        </Field>
      ) : null}
      <Field
        label={t("Aufgabe dieser API")}
        hint={t(
          "Damit deine Agenten wissen, wann sie diesen Dienst verwenden sollen.",
        )}
      >
        <textarea
          value={fields.description || ""}
          onChange={(e) => change("description", e.target.value)}
          placeholder={
            fixed
              ? t("CAPTCHAs bei beauftragten Browseraufgaben bearbeiten")
              : t("Zum Beispiel Kunden und offene Rechnungen abrufen")
          }
          rows={3}
        />
      </Field>
      {!fixed ? (
        <>
          <Field label={t("Dokumentation (optional)")}>
            <input
              type="url"
              value={fields.documentationUrl || ""}
              onChange={(e) => change("documentationUrl", e.target.value)}
              placeholder="https://docs.example.com"
              autoCapitalize="none"
            />
          </Field>
          <Field
            label={t("Testpfad (GET, optional)")}
            hint={t(
              "Relativ zur Basisadresse, z. B. health oder status. Leer testet die Basisadresse. Der Test ver\u00E4ndert keine Daten.",
            )}
          >
            <input
              value={fields.testPath || ""}
              onChange={(e) => change("testPath", e.target.value)}
              placeholder="health"
              autoCapitalize="none"
              spellCheck={false}
            />
          </Field>
          <details className="api-extra">
            <summary>
              {t("Zus\u00E4tzliche Header") + " "}
              {headers.length ? `(${headers.length})` : ""}
            </summary>
            <p className="subtle">
              {t("Zum Beispiel eine Mandantenkennung oder eine API-Version.")}
            </p>
            {headers.map((header, index) => (
              <div className="api-header-row" key={index}>
                <Field label={`Headername ${index + 1}`}>
                  <input
                    value={header.name}
                    onChange={(e) =>
                      updateHeaders(
                        headers.map((h, i) =>
                          i === index ? { ...h, name: e.target.value } : h,
                        ),
                      )
                    }
                    placeholder="X-Tenant-ID"
                    autoCapitalize="none"
                    spellCheck={false}
                  />
                </Field>
                <Field label={`Headerwert ${index + 1}`}>
                  <input
                    type={show ? "text" : "password"}
                    value={header.value}
                    onChange={(e) =>
                      updateHeaders(
                        headers.map((h, i) =>
                          i === index ? { ...h, value: e.target.value } : h,
                        ),
                      )
                    }
                    autoComplete="off"
                  />
                </Field>
                <IconButton
                  type="button"
                  label={t("Header {n0} entfernen", { n0: index + 1 })}
                  onClick={() =>
                    updateHeaders(headers.filter((_, i) => i !== index))
                  }
                >
                  <Trash2 size={18} />
                </IconButton>
              </div>
            ))}
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                updateHeaders([...headers, { name: "", value: "" }])
              }
            >
              <Plus size={16} />
              {t("Header hinzuf\u00FCgen")}
            </Button>
          </details>
        </>
      ) : null}
    </>
  );
}
