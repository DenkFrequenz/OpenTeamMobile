import { describe, it, expect, afterEach } from "vitest";
import english from "../src/locales/en.json";
import { setLanguage, t, locale } from "../src/locale";
afterEach(() => setLanguage("de"));
describe("interface translations", () => {
  it("keeps every parameter and never interprets substituted user text", () => {
    const parameters = (value: string) =>
      [...new Set(value.match(/\{\w+\}/g) ?? [])].sort();
    for (const [source, translation] of Object.entries(english))
      expect(parameters(translation), source).toEqual(parameters(source));
    setLanguage("en");
    expect(t("Mit {name} schreiben", { name: "Hugo {secret}" })).toBe(
      "Chat with Hugo {secret}",
    );
    expect(t("This is user content.")).toBe("This is user content.");
  });
  it("defaults to German and preserves spaces in translated fragments", () => {
    expect(t("Sprache")).toBe("Sprache");
    expect(locale()).toBe("de-DE");
    setLanguage("en");
    expect(t("Sprache")).toBe("Language");
    expect(locale()).toBe("en-GB");
    expect(t(" Schlüssel entfernen ")).toBe(" Remove key ");
  });
});
