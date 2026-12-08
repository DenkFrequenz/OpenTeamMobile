import fallbackTimeZones from "./time-zones.json";
import { Field } from "./ui";
import { t } from "./locale";

const supported =
  typeof Intl.supportedValuesOf === "function"
    ? Intl.supportedValuesOf("timeZone")
    : fallbackTimeZones;

export function TimeZoneSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  // Keep the server's valid aliases selectable as well as canonical IANA names.
  const zones = [...new Set(["UTC", value, ...supported])].sort();
  return (
    <Field label={t("Zeitzone für dein Team")}>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {zones.map((zone) => (
          <option key={zone} value={zone}>
            {zone.replaceAll("_", " ")}
          </option>
        ))}
      </select>
    </Field>
  );
}
