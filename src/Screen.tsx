import { t } from "./locale";
import {
  ComputerMaintenance,
  useComputerMaintenance,
} from "./ComputerMaintenance";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type RFB from "@novnc/novnc/lib/rfb.js";
import {
  Keyboard,
  Maximize,
  RefreshCw,
  MousePointer2,
  Eye,
  Copy,
  ClipboardPaste,
  X,
  RotateCw,
  SlidersHorizontal,
  LoaderCircle,
  Monitor,
} from "lucide-react";
import type { ScreenStatusView } from "@openteam/contracts";
import {
  createComputerControlController,
  ownsComputerControl,
} from "../vendor/packages/client-core/src/computer-control";
import { api, getState } from "./store";
import {
  Avatar,
  Button,
  Confirm,
  ErrorBox,
  Field,
  IconButton,
  Sheet,
  useAction,
} from "./ui";
import { friendlyError, isNative, native } from "./platform";
function deviceControlId() {
  let id = localStorage.getItem("ot:computer-control-id");
  if (!id) {
    id = `android-${crypto.randomUUID()}`;
    localStorage.setItem("ot:computer-control-id", id);
  }
  return id;
}
export function Screen({
  botId,
  onClose,
}: {
  botId: string;
  onClose: () => void;
}) {
  const el = useRef<HTMLDivElement>(null),
    rfb = useRef<RFB | null>(null);
  const [status, setStatus] = useState<ScreenStatusView | null>(null),
    [connected, setConnected] = useState(false),
    [error, setError] = useState<string | null>(null),
    [restart, setRestart] = useState(0),
    [keyboard, setKeyboard] = useState(false),
    [text, setText] = useState(""),
    [fit, setFit] = useState(true),
    [takeover, setTakeover] = useState(false),
    [options, setOptions] = useState(false),
    [landscape, setLandscape] = useState(
      window.innerWidth > window.innerHeight,
    );
  const bot = getState().bootstrap?.bots.find((b) => b.id === botId);
  const maintenance = useComputerMaintenance();
  const maintaining = maintenance.busy;
  const a = useAction(),
    control = useRef(deviceControlId());
  const controller = useMemo(
    () =>
      createComputerControlController(control.current, (active, c) =>
        api().setScreenTakeover(botId, active, false, c),
      ),
    [botId],
  );
  const owned = !maintaining && ownsComputerControl(status, control.current),
    lease = owned ? status?.controlSession?.generation : undefined,
    ready = status !== null && !maintaining;
  useLayoutEffect(() => {
    // Revoke local input immediately, before the next connection is created.
    // noVNC's viewOnly blocks network input but still paints a local touch cursor.
    if (!owned) {
      if (rfb.current) rfb.current.viewOnly = true;
      setKeyboard(false);
    }
  }, [owned]);
  useEffect(() => {
    let active = true,
      inflight = false;
    controller.open();
    const update = async () => {
      if (maintaining) {
        setStatus(null);
        return;
      }
      if (inflight) return;
      inflight = true;
      try {
        const s = await api().screenStatus(botId);
        if (active) {
          setStatus(s);
          controller.observe(s);
        }
      } catch (e) {
        if (active) {
          setStatus(null);
          setError(friendlyError(e));
        }
      } finally {
        inflight = false;
      }
    };
    void update();
    const timer = setInterval(() => void update(), 5000);
    return () => {
      active = false;
      clearInterval(timer);
      void controller.close().catch(() => {});
    };
  }, [botId, controller, maintaining]);
  useEffect(() => {
    if (!ready) return;
    let active = true,
      connection: RFB | null = null;
    const abort = new AbortController();
    setConnected(false);
    setError(null);
    void (async () => {
      try {
        // Loading the optional computer client must never delay the app shell.
        // Import before requesting the short-lived, single-use VNC ticket.
        const { default: RFB } = await import("@novnc/novnc/lib/rfb.js");
        if (!active || !el.current) return;
        const base = getState().session!.baseUrl;
        const vnc = await api().screenVncSession(botId, abort.signal, {
          controlId: control.current,
          generation: lease,
        });
        if (!active || !el.current) return;
        const url = new URL(vnc.path, base + "/");
        if (url.protocol === "https:") url.protocol = "wss:";
        else if (url.protocol === "http:") url.protocol = "ws:";
        if (
          !["ws:", "wss:"].includes(url.protocol) ||
          url.origin.replace(/^ws/, "http") !== new URL(base).origin
        )
          throw new Error(
            t("Der Bildschirmdienst verweist auf einen anderen Server."),
          );
        connection = new RFB(el.current, url.href, {
          credentials: { password: vnc.password },
          wsProtocols: vnc.protocols,
        });
        rfb.current = connection;
        connection.viewOnly = lease === undefined;
        connection.scaleViewport = fit;
        connection.resizeSession = false;
        connection.background = "#000000";
        connection.addEventListener("connect", () => {
          if (active) setConnected(true);
        });
        connection.addEventListener("disconnect", () => {
          if (active) {
            setConnected(false);
            setError(
              t(
                "Bildschirmverbindung getrennt. Du kannst sie erneut verbinden.",
              ),
            );
          }
        });
        connection.addEventListener("securityfailure", () => {
          if (active)
            setError(
              t(
                "Die Bildschirm-Anmeldung wurde abgewiesen. Bitte erneut verbinden.",
              ),
            );
        });
      } catch (e) {
        if (active && !abort.signal.aborted) setError(friendlyError(e));
      }
    })();
    return () => {
      active = false;
      abort.abort();
      connection?.disconnect();
      if (rfb.current === connection) rfb.current = null;
    };
  }, [botId, restart, lease, ready]);
  useEffect(() => {
    if (rfb.current) rfb.current.scaleViewport = fit;
  }, [fit]);
  useEffect(() => {
    const changed = () => setLandscape(window.innerWidth > window.innerHeight);
    window.addEventListener("resize", changed);
    if (isNative)
      void native
        .computerDisplay({ active: true })
        .catch((e) => setError(friendlyError(e)));
    return () => {
      window.removeEventListener("resize", changed);
      if (isNative)
        void native.computerDisplay({ active: false }).catch(() => {});
      else {
        const orientation = window.screen.orientation as ScreenOrientation & {
          unlock?: () => void;
        };
        orientation?.unlock?.();
        if (document.fullscreenElement)
          void document.exitFullscreen().catch(() => {});
      }
    };
  }, []);
  const rotate = () =>
    void a.run(async () => {
      if (isNative)
        await native.computerDisplay({
          active: true,
          orientation: landscape ? "portrait" : "landscape",
        });
      else {
        const orientation = window.screen.orientation as ScreenOrientation & {
          lock?: (value: string) => Promise<void>;
        };
        if (!orientation?.lock)
          throw new Error(
            t(
              "Bitte drehe dein Ger\u00E4t. In der Android-App kannst du die Ausrichtung direkt umschalten.",
            ),
          );
        if (!document.fullscreenElement)
          await document.documentElement.requestFullscreen();
        await orientation.lock(landscape ? "portrait" : "landscape");
      }
    });
  const controlButton = (
    <Button
      className="takeover-button"
      busy={a.busy}
      disabled={!connected}
      onClick={() => {
        if (
          !owned &&
          status?.controlSession &&
          status.controlSession.id !== control.current
        ) {
          setTakeover(true);
          return;
        }
        void a.run(async () => {
          if (owned) {
            const s = await controller.giveBack();
            if (s) setStatus(s);
          } else await take();
        });
      }}
    >
      {owned ? (
        <>
          <Eye size={18} />
          <span>{t("Steuerung zur\u00FCckgeben")}</span>
        </>
      ) : (
        <>
          <MousePointer2 size={18} />
          <span>{t("\u00DCbernehmen")}</span>
        </>
      )}
    </Button>
  );
  const close = () =>
    void a.run(async () => {
      await controller.giveBack();
      onClose();
    });
  const take = async (force = false) => {
    const s = await controller.take(force);
    if (s) setStatus(s);
    setTakeover(false);
  };
  return (
    <Sheet
      fullScreen
      className="computer-viewer"
      title={`Computer · ${bot?.name ?? "Agent"}`}
      onClose={close}
      header={
        <header className="computer-topbar">
          <IconButton
            label={t("Schlie\u00DFen")}
            onClick={close}
            disabled={a.busy}
          >
            <X />
          </IconButton>
          <div className="computer-heading">
            <h2>
              {t("Computer von") + " "}
              {bot?.name ?? "deinem Agenten"}
            </h2>
            <div className="computer-status" role="status">
              <i className={connected ? "connected" : ""} />
              {maintaining
                ? t("Computer wird gewartet …")
                : connected
                  ? owned
                    ? t("Du steuerst den Computer")
                    : t("Live-Ansicht")
                  : error
                    ? t("Verbindung unterbrochen")
                    : t("Wird verbunden \u2026")}
            </div>
          </div>
          <IconButton
            label={t("Bildschirmoptionen")}
            aria-expanded={options}
            onClick={() => setOptions(!options)}
          >
            <SlidersHorizontal />
          </IconButton>
        </header>
      }
    >
      <div className="computer-ownership">
        <Avatar
          name={bot?.name ?? "Agent"}
          color={bot?.color}
          icon={bot?.icon}
        />
        <span>
          {owned
            ? t("Du hast die Steuerung")
            : status?.controlSession
              ? t("Ein anderes Ger\u00E4t steuert")
              : t("Du schaust deinem Agenten zu")}
        </span>
        {controlButton}
      </div>
      <div className="computer-stage">
        <div
          className="screen-canvas"
          ref={el}
          inert={!owned}
          data-view-only={!owned}
        />
        {!connected && (!error || maintaining) ? (
          <div className="computer-loading">
            <LoaderCircle className="spin" />
            <span>
              {maintaining
                ? t("Computer wird gewartet …")
                : t("Computer wird verbunden")}
            </span>
          </div>
        ) : null}
      </div>
      <div className="computer-feedback">
        <ErrorBox error={maintaining ? null : (error ?? a.error)} />
      </div>
      <footer className="computer-footer">
        <Button variant="ghost" onClick={rotate} busy={a.busy}>
          <RotateCw size={21} />
          <span>{landscape ? t("Hochformat") : t("Querformat")}</span>
        </Button>
        <Button
          variant="ghost"
          disabled={!owned || !connected}
          onClick={() => setKeyboard(!keyboard)}
        >
          <Keyboard size={21} />
          <span>{t("Tastatur")}</span>
        </Button>
        <Button variant="ghost" onClick={() => setFit(!fit)}>
          <Maximize size={21} />
          <span>{fit ? t("Originalgr\u00F6\u00DFe") : t("Einpassen")}</span>
        </Button>
      </footer>
      {options ? (
        <Sheet
          title={t("Bildschirmoptionen")}
          titleContent={t("Bildschirm\u00ADoptionen")}
          className="screen-options"
          onClose={() => setOptions(false)}
          help={{
            label: t("Hilfe zu den Bildschirmoptionen"),
            content: (
              <>
                <p>
                  {t(
                    "Mit „Übernehmen“ steuerst du den Computer. Die Eingaben des Agenten pausieren, bis du die Steuerung zurückgibst oder die Ansicht schließt.",
                  )}
                </p>
                <p>
                  {t(
                    "In Originalgröße kannst du den Bildausschnitt verschieben. Im Querformat hast du mehr Platz.",
                  )}
                </p>
              </>
            ),
          }}
        >
          <div className="menu-stack">
            <Button
              variant="secondary"
              onClick={() => {
                setRestart((v) => v + 1);
                setOptions(false);
              }}
            >
              <RefreshCw size={18} />
              {t("Neu verbinden")}
            </Button>
          </div>
          <ComputerMaintenance maintenance={maintenance} />
        </Sheet>
      ) : null}
      {owned && connected && keyboard ? (
        <Sheet title={t("Computertastatur")} onClose={() => setKeyboard(false)}>
          <div className="screen-keyboard">
            <Field label={t("Text auf dem Server einf\u00FCgen")}>
              <textarea
                rows={3}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </Field>
            <div className="actions wrap">
              <Button
                disabled={!text}
                busy={a.busy}
                onClick={() =>
                  void a.run(async () => {
                    await api().screenClipboard(
                      botId,
                      { action: "paste", text },
                      undefined,
                      { controlId: control.current, generation: lease },
                    );
                    setText("");
                  })
                }
              >
                <ClipboardPaste size={17} />
                {t("Einf\u00FCgen")}
              </Button>
              <Button
                variant="secondary"
                onClick={() =>
                  void a.run(async () => {
                    const r = await api().screenClipboard(
                      botId,
                      { action: "copy" },
                      undefined,
                      { controlId: control.current, generation: lease },
                    );
                    setText(r.text ?? "");
                  })
                }
              >
                <Copy size={17} />
                {t("Auswahl lesen")}
              </Button>
              {[
                ["Enter", 0xff0d],
                ["Tab", 0xff09],
                ["Esc", 0xff1b],
                ["⌫", 0xff08],
                ["↑", 0xff52],
                ["↓", 0xff54],
                ["←", 0xff51],
                ["→", 0xff53],
              ].map(([label, key]) => (
                <Button
                  variant="secondary"
                  key={label}
                  onClick={() => rfb.current?.sendKey(Number(key))}
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>
        </Sheet>
      ) : null}
      {takeover ? (
        <Confirm
          title={t("Steuerung hier \u00FCbernehmen?")}
          danger={false}
          onCancel={() => setTakeover(false)}
          onConfirm={() => take(true)}
        >
          {t(
            "Der Computer wird bereits \u00FCber ein anderes Ger\u00E4t gesteuert. Dessen Steuerung wird beendet.",
          )}
        </Confirm>
      ) : null}
    </Sheet>
  );
}
