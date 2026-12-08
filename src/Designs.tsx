import { t } from "./locale";
import { Check } from "lucide-react";
import { SettingsPage, Field } from "./ui";
import type { Preferences } from "./Settings";
export const designs = [
  {
    id: "studio",
    name: "Studio",
    get description() {
      return t("Papier & Serifenschrift");
    },
    theme: "light",
  },
  {
    id: "aurora",
    name: "Aurora",
    get description() {
      return t("Nordlicht & Glas");
    },
    theme: "dark",
  },
  {
    id: "orbit",
    name: "Orbit",
    get description() {
      return t("Sterne & Planeten");
    },
    theme: "dark",
  },
  {
    id: "botanik",
    get name() {
      return t("Botanik");
    },
    get description() {
      return t("Botanische Illustration");
    },
    theme: "light",
  },
  {
    id: "blueprint",
    name: "Blueprint",
    get description() {
      return t("Raster & Monospace");
    },
    theme: "dark",
  },
  {
    id: "pop",
    name: "Pop",
    get description() {
      return t("Konturen & Popfarben");
    },
    theme: "light",
  },
] as const;
export type DesignId = (typeof designs)[number]["id"];
export function DesignPicker({
  preferences,
  onChange,
  onClose,
}: {
  preferences: Preferences;
  onChange: (preferences: Preferences) => void;
  onClose: () => void;
}) {
  const selected = preferences.design ?? "aurora";
  return (
    <SettingsPage
      contained={false}
      title={t("Design & Effekte")}
      help={{
        label: t("Hilfe"),
        content: (
          <>
            <p>
              {t(
                "Bewegte Hintergr\u00FCnde und sanfte \u00DCberg\u00E4nge. Die Systemeinstellung f\u00FCr reduzierte Bewegung wird ber\u00FCcksichtigt.",
              )}
            </p>
            <p className="subtle">
              {t(
                "Die Bilder sind in der App gespeichert. Deine Auswahl bleibt nach dem Neustart erhalten.",
              )}
            </p>
          </>
        ),
      }}
      className="design-gallery"
      onClose={onClose}
    >
      <div className="design-grid">
        {designs.map((d) => (
          <button
            type="button"
            className="design-card"
            key={d.id}
            aria-label={"Design " + d.name}
            aria-pressed={selected === d.id}
            onClick={() =>
              onChange({ ...preferences, design: d.id, theme: d.theme })
            }
          >
            <div
              className="design-preview"
              data-preview={d.id}
              aria-hidden="true"
            >
              <div className="preview-art" />
              <div className="preview-window">
                <span className="preview-caption">{t("DEIN ARBEITSRAUM")}</span>
                <strong>{d.name}</strong>
                <div className="preview-layout">
                  <i />
                  <i />
                  <i />
                </div>
                <span className="preview-button">
                  {t("Los geht\u2019s") + " "}
                  <span>↗</span>
                </span>
              </div>
            </div>
            <div className="design-card-copy">
              <strong>
                {d.name}
                {selected === d.id ? <Check size={18} /> : null}
              </strong>
              <small>{d.description}</small>
            </div>
          </button>
        ))}
      </div>
      <label className="toggle-row design-motion">
        <span>
          <strong>{t("Animationen & Effekte")}</strong>
        </span>
        <input
          type="checkbox"
          checked={preferences.effects !== false}
          onChange={(e) =>
            onChange({ ...preferences, effects: e.target.checked })
          }
        />
      </label>
      <div className="display-options">
        <Field label={t("Farbschema")}>
          <select
            value={preferences.theme}
            onChange={(e) =>
              onChange({
                ...preferences,
                theme: e.target.value as Preferences["theme"],
              })
            }
          >
            <option value="dark">{t("Dunkel")}</option>
            <option value="light">{t("Hell")}</option>
            <option value="system">{t("Wie das Ger\u00E4t")}</option>
          </select>
        </Field>
        <Field label={t("Textgr\u00F6\u00DFe")}>
          <select
            value={preferences.textSize}
            onChange={(e) =>
              onChange({
                ...preferences,
                textSize: e.target.value as Preferences["textSize"],
              })
            }
          >
            <option value="normal">Normal</option>
            <option value="large">{t("Gro\u00DF")}</option>
          </select>
        </Field>
      </div>
    </SettingsPage>
  );
}
