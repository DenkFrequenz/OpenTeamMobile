import { useEffect, useRef, useState } from "react";
import { CircleCheck, LoaderCircle, Power, RotateCcw } from "lucide-react";
import { request } from "./store";
import { t } from "./locale";
import { Button, Confirm, ErrorBox } from "./ui";

type Action = "restart" | "reset";
type Maintenance = {
  version: number;
  scope: "shared-computer";
  supported: Action[];
  job: null | {
    id: string;
    action: Action;
    state: "queued" | "running" | "completed" | "failed";
    phase:
      | "stopping"
      | "resetting"
      | "starting"
      | "finishing"
      | "recovering"
      | "ready"
      | "failed";
    error: string | null;
  };
};
const endpoint = "/api/computer-lifecycle";

export function useComputerMaintenance() {
  const [value, setValue] = useState<Maintenance | null>(null);
  const [error, setError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const pending = useRef<{ action: Action; id: string } | null>(null);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    let running = false;
    const update = async () => {
      if (running) return;
      running = true;
      try {
        const next = await request<Maintenance>(endpoint, {
          signal: AbortSignal.timeout(8000),
        });
        if (
          next.version !== 1 ||
          next.scope !== "shared-computer" ||
          !Array.isArray(next.supported)
        )
          throw new Error("unsupported");
        if (active.current) {
          setValue(next);
          setError(false);
        }
      } catch {
        if (active.current) setError(true);
      } finally {
        running = false;
      }
    };
    void update();
    const timer = setInterval(() => void update(), 3000);
    return () => {
      active.current = false;
      clearInterval(timer);
    };
  }, []);
  const submit = async (action: Action) => {
    // Retain the request ID across an uncertain network response: retrying must
    // not reset a computer a second time after the first request completed.
    if (pending.current?.action !== action)
      pending.current = { action, id: crypto.randomUUID() };
    setSubmitting(true);
    try {
      const next = await request<Maintenance>(endpoint, {
        method: "POST",
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify({
          action,
          requestId: pending.current.id,
          confirmation: "shared-computer",
        }),
      });
      if (active.current) {
        setValue(next);
        setError(false);
      }
      pending.current = null;
    } catch {
      throw new Error(
        t(
          "Keine Bestätigung vom Wartungsdienst. Prüfe den Status oder versuche es erneut.",
        ),
      );
    } finally {
      if (active.current) setSubmitting(false);
    }
  };
  const busy =
    submitting ||
    value?.job?.state === "queued" ||
    value?.job?.state === "running";
  return { value, error, busy, submit };
}

const phaseText = (phase?: string) => {
  switch (phase) {
    case "resetting":
      return t("Die Computerumgebung wird frisch eingerichtet …");
    case "starting":
      return t("Der Computer startet …");
    case "recovering":
      return t("Der bisherige Zustand wird wiederhergestellt …");
    default:
      return t("Laufende Arbeit wird beendet …");
  }
};

export function ComputerMaintenance({
  maintenance,
}: {
  maintenance: ReturnType<typeof useComputerMaintenance>;
}) {
  const [confirm, setConfirm] = useState<Action | null>(null);
  const { value, error, busy, submit } = maintenance;
  return (
    <section className="computer-maintenance">
      <div className="maintenance-heading">
        <h3>{t("Computer verwalten")}</h3>
        <p className="subtle">{t("Gemeinsame Umgebung für alle Agenten")}</p>
      </div>
      <div className="maintenance-actions">
        <Button
          variant="secondary"
          disabled={busy || error || !value?.supported.includes("restart")}
          onClick={() => setConfirm("restart")}
        >
          <Power size={20} />
          {t("Neu starten")}
        </Button>
        <Button
          variant="danger"
          disabled={busy || error || !value?.supported.includes("reset")}
          onClick={() => setConfirm("reset")}
        >
          <RotateCcw size={20} />
          {t("Zurücksetzen")}
        </Button>
      </div>
      {busy ? (
        <p className="maintenance-status" role="status">
          <LoaderCircle className="spin" size={18} aria-hidden="true" />
          <span>{phaseText(value?.job?.phase)}</span>
        </p>
      ) : null}
      {!busy && value?.job?.state === "completed" ? (
        <p className="maintenance-status completed" role="status">
          <CircleCheck size={18} aria-hidden="true" />
          <span>
            {value.job.action === "reset"
              ? t("Der Computer ist frisch eingerichtet und bereit.")
              : t("Der Computer wurde neu gestartet.")}
          </span>
        </p>
      ) : null}
      <ErrorBox
        error={
          error
            ? t(
                "Der Wartungsdienst ist nicht erreichbar. Die Verbindung wird erneut geprüft.",
              )
            : value?.job?.state === "failed"
              ? value.job.error === "maintenance_failed_recovered"
                ? t(
                    "Die Wartung ist fehlgeschlagen. Der vorherige Zustand wurde wiederhergestellt. Du kannst es erneut versuchen.",
                  )
                : t(
                    "Die Wartung konnte nicht abgeschlossen werden. Bitte erneut versuchen oder den Serverdienst prüfen.",
                  )
              : null
        }
      />
      {confirm ? (
        <Confirm
          title={
            confirm === "reset"
              ? t("Gemeinsamen Computer zurücksetzen?")
              : t("Gemeinsamen Computer neu starten?")
          }
          danger={confirm === "reset"}
          confirmLabel={
            confirm === "reset"
              ? t("Jetzt zurücksetzen")
              : t("Jetzt neu starten")
          }
          onCancel={() => setConfirm(null)}
          onConfirm={async () => {
            await submit(confirm);
            setConfirm(null);
          }}
        >
          {confirm === "reset"
            ? t(
                "Die Computerumgebung aller Agenten wird neu eingerichtet. Arbeitsdateien, Downloads, Browserdaten und selbst installierte Programme im Benutzerbereich werden gelöscht. Chats, Agentenprofile, Wissen und gespeicherte Zugänge bleiben erhalten. Laufende Arbeit wird beendet. Der Server selbst wird nicht zurückgesetzt.",
              )
            : t(
                "Die Computerumgebung aller Agenten startet neu. Laufende Arbeit wird beendet. Dateien, Browserdaten, Chats und Einstellungen bleiben erhalten. Der Server selbst wird nicht neu gestartet.",
              )}
        </Confirm>
      ) : null}
    </section>
  );
}
