import { t } from "./locale";
import { RobotFigure } from "./RobotFigure";
import {
  Children,
  cloneElement,
  isValidElement,
  useId,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
  type ButtonHTMLAttributes,
} from "react";
import { createPortal } from "react-dom";
import {
  X,
  LoaderCircle,
  AlertCircle,
  Bot,
  Users,
  ChevronLeft,
  Check,
  Glasses,
  Tv,
  SquareTerminal,
  Box,
  Hexagon,
  Cpu,
  HardHat,
  Lightbulb,
  Bird,
  ScanEye,
  PanelsTopLeft,
  CircleHelp,
  Search,
} from "lucide-react";
import { friendlyError } from "./platform";
export function Button({
  children,
  busy,
  variant = "primary",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  busy?: boolean;
  variant?: "primary" | "secondary" | "danger" | "ghost";
}) {
  return (
    <button
      {...props}
      className={`button ${variant} ${props.className ?? ""}`}
      disabled={props.disabled || busy}
    >
      {busy ? <LoaderCircle className="spin" size={18} /> : null}
      {children}
    </button>
  );
}
export function IconButton({
  label,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
}) {
  return (
    <button
      {...props}
      className={`icon-button ${props.className ?? ""}`}
      aria-label={label}
      title={label}
    >
      {children}
    </button>
  );
}
export function ErrorBox({ error }: { error: string | null | undefined }) {
  return error ? (
    <div className="error-box" role="alert">
      <AlertCircle size={18} />
      <span>{t(error)}</span>
    </div>
  ) : null;
}
export function SearchDock({
  label,
  placeholder,
  value,
  onChange,
  className = "",
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className={`list-search-dock ${className}`}>
      <div className="search-box" role="search">
        <Search size={18} aria-hidden="true" />
        <input
          ref={input}
          aria-label={label}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete="off"
        />
        {value ? (
          <IconButton
            label={t("Suche löschen")}
            onClick={() => {
              onChange("");
              input.current?.focus({ preventScroll: true });
            }}
          >
            <X size={16} />
          </IconButton>
        ) : null}
      </div>
    </div>
  );
}
export function Empty({
  icon,
  title,
  children,
  action,
}: {
  icon?: ReactNode;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-icon">{icon ?? <Bot size={28} />}</div>
      <h2>{title}</h2>
      {children ? <p>{children}</p> : null}
      {action}
    </div>
  );
}
const robotIcons: Record<string, typeof Bot> = {
  classic: Bot,
  goggles: Glasses,
  "tv-head": Tv,
  terminal: SquareTerminal,
  pod: Box,
  "hex-visor": Hexagon,
  chip: Cpu,
  helmet: HardHat,
  bulb: Lightbulb,
  owl: Bird,
  periscope: ScanEye,
  "dual-screen": PanelsTopLeft,
};
export function Avatar({
  name,
  color,
  icon,
  group = false,
  size = "",
}: {
  name: string;
  color?: string;
  icon?: string;
  group?: boolean;
  size?: string;
}) {
  const RobotIcon = icon ? robotIcons[icon] : undefined;
  const emoji =
    icon && /\p{Extended_Pictographic}/u.test(icon) && [...icon].length <= 12;
  return (
    <div
      className={`avatar ${size}`}
      style={
        {
          "--avatar-color": /^#[\da-f]{6}$/i.test(color ?? "")
            ? color
            : "#83e7c5",
        } as React.CSSProperties
      }
    >
      {RobotIcon ? (
        <RobotFigure kind={icon!} />
      ) : emoji ? (
        <span>{icon}</span>
      ) : group ? (
        <Users size={24} />
      ) : (
        name.slice(0, 2).toUpperCase()
      )}
    </div>
  );
}
export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "good" | "warn" | "bad";
}) {
  return <span className={`badge ${tone}`}>{children}</span>;
}
function labelControl(
  children: ReactNode,
  id: string,
  hint: boolean,
): ReactNode {
  return Children.map(children, (child) => {
    if (!isValidElement(child)) return child;
    const element = child as ReactElement<{
      children?: ReactNode;
      id?: string;
      "aria-describedby"?: string;
    }>;
    if (
      typeof child.type === "string" &&
      ["input", "select", "textarea"].includes(child.type)
    )
      return cloneElement(element, {
        id,
        "aria-describedby": hint ? `${id}-hint` : undefined,
      });
    if (element.props.children)
      return cloneElement(
        element,
        {},
        labelControl(element.props.children, id, hint),
      );
    return child;
  });
}
export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div className="field">
      <div className="field-label">
        <label htmlFor={id}>{label}</label>
        {hint ? (
          <HelpButton label={t("Hilfe zu {name}", { name: label })}>
            <p>{hint}</p>
          </HelpButton>
        ) : null}
      </div>
      {labelControl(children, id, false)}
    </div>
  );
}
export function Section({
  title,
  children,
  subtitle,
}: {
  title: string;
  children: ReactNode;
  subtitle?: string;
}) {
  return (
    <section className="section">
      <div className="section-heading">
        <h2>{title}</h2>
        {subtitle ? <p>{subtitle}</p> : null}
      </div>
      {children}
    </section>
  );
}
function useDialog(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null),
    close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.focus({ preventScroll: true });
    const isTop = () =>
      Array.from(document.querySelectorAll('[role="dialog"]')).at(-1) ===
      ref.current;
    const key = (e: KeyboardEvent) => {
      if (!isTop()) return;
      if (e.key === "Escape") {
        e.preventDefault();
        close.current();
      }
      if (e.key === "Tab") {
        const nodes = ref.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), textarea, select, a[href], [tabindex="0"]',
        );
        if (!nodes?.length) return;
        const first = nodes[0],
          last = nodes[nodes.length - 1];
        if (
          e.shiftKey &&
          (document.activeElement === first ||
            document.activeElement === ref.current)
        ) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    const back = () => {
      if (isTop()) close.current();
    };
    window.addEventListener("keydown", key);
    window.addEventListener("ot:back", back);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("ot:back", back);
      previous?.focus({ preventScroll: true });
    };
  }, []);
  return ref;
}
function HelpOverlay({
  id,
  label,
  children,
  onClose,
  standalone = false,
}: {
  id: string;
  label: string;
  children: ReactNode;
  onClose: () => void;
  standalone?: boolean;
}) {
  const backdrop = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!standalone) return;
    const siblings = Array.from(document.body.children)
      .filter(
        (node): node is HTMLElement =>
          node instanceof HTMLElement && node !== backdrop.current,
      )
      .map((node) => ({ node, inert: node.inert }));
    siblings.forEach(({ node }) => {
      node.inert = true;
    });
    return () => {
      siblings.forEach(({ node, inert }) => {
        node.inert = inert;
      });
    };
  }, [standalone]);
  const ref = useDialog(onClose);
  return (
    <div
      ref={backdrop}
      className={`sheet-help-backdrop ${standalone ? "standalone-help" : ""}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="sheet-help-dialog"
        id={id}
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        aria-describedby={`${id}-content`}
      >
        <header className="sheet-help-header">
          <h2>{t("Hilfe")}</h2>
          <IconButton label={t("Schließen")} onClick={onClose}>
            <X />
          </IconButton>
        </header>
        <div className="sheet-help-content" id={`${id}-content`}>
          {children}
        </div>
      </div>
    </div>
  );
}
export function HelpButton({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      <IconButton
        type="button"
        className="help-button"
        label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(true)}
      >
        <CircleHelp size={20} />
      </IconButton>
      {open
        ? createPortal(
            <HelpOverlay
              id={id}
              label={label}
              standalone
              onClose={() => setOpen(false)}
            >
              {children}
            </HelpOverlay>,
            document.body,
          )
        : null}
    </>
  );
}
export function Sheet({
  title,
  titleContent,
  children,
  onClose,
  wide = false,
  fullScreen = false,
  className = "",
  header,
  footer,
  help,
  closeAsBack = false,
}: {
  title: string;
  titleContent?: ReactNode;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
  fullScreen?: boolean;
  className?: string;
  header?: ReactNode;
  footer?: ReactNode;
  help?: { label: string; content: ReactNode };
  closeAsBack?: boolean;
}) {
  const [helpOpen, setHelpOpen] = useState(false);
  const helpId = useId();
  const ref = useDialog(onClose);
  return (
    <div
      className={`sheet-backdrop ${fullScreen ? "fullscreen-backdrop" : ""}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`sheet ${wide ? "wide" : ""} ${fullScreen ? "fullscreen-sheet" : ""} ${help ? "sheet-with-help" : ""} ${footer ? "sheet-with-footer" : ""} ${className}`}
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        aria-hidden={helpOpen || undefined}
        inert={helpOpen || undefined}
      >
        {header ?? (
          <header className="sheet-header">
            {help ? (
              <>
                <div className="sheet-title-group">
                  <h2>{titleContent ?? title}</h2>
                </div>
                <IconButton
                  className={`sheet-help-toggle ${closeAsBack ? "help-right" : "help-left"}`}
                  label={help.label}
                  aria-expanded={helpOpen}
                  aria-haspopup="dialog"
                  aria-controls={helpOpen ? helpId : undefined}
                  onClick={() => setHelpOpen(true)}
                >
                  <CircleHelp size={20} />
                </IconButton>
              </>
            ) : (
              <h2>{titleContent ?? title}</h2>
            )}
            <IconButton
              label={t(closeAsBack ? "Zurück" : "Schließen")}
              className={closeAsBack ? "sheet-back" : undefined}
              data-back={closeAsBack || undefined}
              onClick={onClose}
            >
              {closeAsBack ? <ChevronLeft /> : <X />}
            </IconButton>
          </header>
        )}
        <div className="sheet-body">{children}</div>
        {footer ? <div className="sheet-footer">{footer}</div> : null}
      </div>
      {help && helpOpen ? (
        <HelpOverlay
          id={helpId}
          label={help.label}
          onClose={() => setHelpOpen(false)}
        >
          {help.content}
        </HelpOverlay>
      ) : null}
    </div>
  );
}
export function SettingsPage({
  children,
  className = "",
  contained = true,
  ...props
}: Omit<Parameters<typeof Sheet>[0], "fullScreen"> & {
  contained?: boolean;
}) {
  return (
    <Sheet {...props} fullScreen className={`settings-subpage ${className}`}>
      {contained ? <div className="settings-panel">{children}</div> : children}
    </Sheet>
  );
}
export function PageHeader({
  title,
  subtitle,
  action,
  onBack,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  onBack?: () => void;
}) {
  return (
    <header className="page-header">
      {onBack ? (
        <IconButton label={t("Zur\u00FCck")} data-back onClick={onBack}>
          <ChevronLeft />
        </IconButton>
      ) : null}
      <div className="page-title">
        <h1>{title}</h1>
        {subtitle ? <p>{subtitle}</p> : null}
      </div>
      {action}
    </header>
  );
}
export function useAction() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null);
  return {
    busy,
    error,
    setError,
    run: async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
      if (busy) return;
      setBusy(true);
      setError(null);
      try {
        return await fn();
      } catch (e) {
        setError(friendlyError(e));
        return undefined;
      } finally {
        setBusy(false);
      }
    },
  };
}
export function Confirm({
  title,
  children,
  onCancel,
  onConfirm,
  danger = true,
  confirmLabel,
}: {
  title: string;
  children: ReactNode;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
  danger?: boolean;
  confirmLabel?: string;
}) {
  const a = useAction();
  return (
    <Sheet
      title={title}
      onClose={() => {
        if (!a.busy) onCancel();
      }}
    >
      <p>{children}</p>
      <ErrorBox error={a.error} />
      <div className="actions">
        <Button variant="secondary" disabled={a.busy} onClick={onCancel}>
          {t("Abbrechen")}
        </Button>
        <Button
          variant={danger ? "danger" : "primary"}
          busy={a.busy}
          onClick={() => void a.run(onConfirm)}
        >
          {confirmLabel ??
            (danger ? (
              t("Best\u00E4tigen")
            ) : (
              <>
                <Check size={18} />
                {t("Best\u00E4tigen")}
              </>
            ))}
        </Button>
      </div>
    </Sheet>
  );
}
