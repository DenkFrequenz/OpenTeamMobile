import { t } from "./locale";
import { useEffect, useState } from "react";
import { Eye, EyeOff, ShieldCheck } from "lucide-react";
import { request } from "./store";
import { Button, ErrorBox, Field } from "./ui";
export function TotpFields({
  fields,
  setFields,
  show,
}: {
  fields: Record<string, string>;
  setFields: (fields: Record<string, string>) => void;
  show: boolean;
}) {
  const enabled = fields.totpEnabled === "true";
  const change = (name: string, value: string) =>
    setFields({ ...fields, [name]: value });
  return (
    <section className="totp-settings">
      <label className="vault-share">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => change("totpEnabled", String(e.target.checked))}
        />
        <span>
          <strong>{t("Authenticator / 2FA verwenden")}</strong>
        </span>
      </label>
      {enabled ? (
        <>
          <Field
            label={t("2FA-Einrichtungsschl\u00FCssel oder otpauth-Link")}
            hint={t(
              "Den Schl\u00FCssel aus der 2FA-Einrichtung der Webseite \u00FCbernehmen, keinen aktuellen sechsstelligen Code.",
            )}
          >
            <input
              required
              type={show ? "text" : "password"}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={fields.totpSecret ?? ""}
              onChange={(e) => change("totpSecret", e.target.value)}
              maxLength={4096}
            />
          </Field>
          <details className="totp-advanced">
            <summary>{t("Erweiterte Authenticator-Einstellungen")}</summary>
            <p className="subtle">
              {t(
                "Nur anpassen, wenn der Dienst andere Werte nennt. Ein otpauth-Link \u00FCbernimmt seine eigenen Einstellungen.",
              )}
            </p>
            <Field label={t("Algorithmus")}>
              <select
                value={fields.totpAlgorithm || "SHA1"}
                onChange={(e) => change("totpAlgorithm", e.target.value)}
              >
                <option>SHA1</option>
                <option>SHA256</option>
                <option>SHA512</option>
              </select>
            </Field>
            <Field label={t("Code-L\u00E4nge")}>
              <select
                value={fields.totpDigits || "6"}
                onChange={(e) => change("totpDigits", e.target.value)}
              >
                <option value="6">{t("6 Stellen")}</option>
                <option value="8">{t("8 Stellen")}</option>
              </select>
            </Field>
            <Field label={t("Code-Intervall in Sekunden")}>
              <input
                type="number"
                min={15}
                max={120}
                required
                value={fields.totpPeriod || "30"}
                onChange={(e) => change("totpPeriod", e.target.value)}
              />
            </Field>
          </details>
        </>
      ) : null}
    </section>
  );
}
/** Read the server clock instead of relying on the phone's clock. Hide on backgrounding. */
export function TotpCode({ id }: { id: string }) {
  const [shown, setShown] = useState(false),
    [code, setCode] = useState(""),
    [remaining, setRemaining] = useState(0),
    [period, setPeriod] = useState(30),
    [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!shown) return;
    let active = true,
      loading = false,
      deadline = 0;
    const controller = new AbortController();
    const update = async () => {
      if (!active || document.visibilityState === "hidden") return;
      if (deadline > performance.now()) {
        setRemaining(Math.ceil((deadline - performance.now()) / 1000));
        return;
      }
      setCode("");
      setRemaining(0);
      if (loading) return;
      loading = true;
      const start = performance.now();
      try {
        const value = await request<{
          code: string;
          period: number;
          serverTime: number;
          expiresAt: number;
        }>("/api/v0/private-vault/" + id + "/totp", {
          method: "POST",
          signal: controller.signal,
        });
        if (!active) return;
        deadline = start + value.expiresAt - value.serverTime;
        if (deadline <= performance.now())
          throw new Error(
            t("Der Code ist bereits abgelaufen. Bitte erneut abrufen."),
          );
        setCode(value.code);
        setPeriod(value.period);
        setRemaining(Math.ceil((deadline - performance.now()) / 1000));
      } catch (e) {
        if (active) {
          setError(e instanceof Error ? e.message : String(e));
          setShown(false);
        }
      } finally {
        loading = false;
      }
    };
    const conceal = () => {
      if (document.visibilityState === "hidden") {
        setShown(false);
        setCode("");
      }
    };
    void update();
    const timer = window.setInterval(() => void update(), 250);
    document.addEventListener("visibilitychange", conceal);
    return () => {
      active = false;
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", conceal);
    };
  }, [shown, id]);
  return (
    <section className="totp-code-panel">
      <div className="totp-code-heading">
        <ShieldCheck size={23} />
        <div>
          <strong>{t("2FA-Code")}</strong>
          <small>{t("F\u00FCr den gespeicherten Zugang")}</small>
        </div>
      </div>
      {shown ? (
        <>
          <output className="totp-code" aria-label={t("Aktueller 2FA-Code")}>
            {code ? code.replace(/(.{3,4})(?=.{3,4}$)/, "$1 ") : "··· ···"}
          </output>
          <progress max={period} value={remaining} />
          <p className="subtle">
            {code
              ? t(
                  "Noch {n0} Sekunden g\u00FCltig \u00B7 erneuert sich automatisch",
                  { n0: remaining },
                )
              : t("Code wird sicher abgerufen \u2026")}
          </p>
        </>
      ) : null}
      <Button
        type="button"
        variant="secondary"
        onClick={() => {
          setError(null);
          setCode("");
          setShown(!shown);
        }}
      >
        {shown ? <EyeOff size={17} /> : <Eye size={17} />}{" "}
        {shown ? t("2FA-Code verbergen") : t("2FA-Code anzeigen")}
      </Button>
      <ErrorBox error={error} />
    </section>
  );
}
