import { test, expect, type Page } from "@playwright/test";
const fixture = "http://127.0.0.1:19889";
test.beforeEach(async ({ page, request }) => {
  await request.post(fixture + "/__test/reset");
  await page.addInitScript(() => {
    const state = { spoken: [] as any[], current: null as any, pauses: 0, resumes: 0, cancellations: 0 };
    (window as any).speechTest = state;
    (window as any).SpeechSynthesisUtterance = class { text: string; constructor(text: string) { this.text = text; } };
    const engine = Object.assign(new EventTarget(), {
      getVoices: () => [{ voiceURI: "de-local", name: "Deutsch", lang: "de-DE", localService: true, default: true }, { voiceURI: "de-other", name: "Andere Stimme", lang: "de-DE", localService: true }],
      speak: (u: any) => { state.current = u; state.spoken.push(u); setTimeout(() => { if (state.current === u) u.onstart?.(); }, 20); },
      pause: () => state.pauses++, resume: () => state.resumes++,
      cancel: () => { state.current = null; state.cancellations++; },
    });
    Object.defineProperty(window, "speechSynthesis", { value: engine, configurable: true });
  });
});
async function enter(page: Page) {
  await page.goto("/");
  await expect(page.locator(".setup, .login, .bottom-nav").first()).toBeVisible();
  if (await page.locator(".setup").count()) {
    await expect(page.locator(".setup")).not.toHaveAttribute("data-step", "loading");
    for (const [step, name] of [["0", "Einrichtung starten"], ["1", "Weiter"], ["2", "Verstanden und weiter"], ["3", "Mein Server ist bereit"]])
      if (await page.locator(".setup").getAttribute("data-step") === step) await page.getByRole("button", { name, exact: true }).click();
  }
  if (await page.getByLabel("Serveradresse").isVisible()) {
    await page.getByLabel("Serveradresse").fill(fixture);
    await page.getByLabel("Benutzername", { exact: true }).fill("tester");
    await page.getByLabel("Passwort", { exact: true }).fill("test-password");
    await page.getByRole("button", { name: "Mit meinem Team verbinden" }).click();
  }
  await expect(page.locator(".bottom-nav")).toBeAttached();
}
test("message reading pauses, resumes, switches and stops when leaving the chat", async ({ page }) => {
  await enter(page);
  await page.getByRole("button", { name: "Chats", exact: true }).click();
  await page.locator("button.chat-row").filter({ hasText: "Mira" }).first().click();
  await page.getByLabel("Nachricht", { exact: true }).fill("Eine zweite Nachricht zum Wechseln der Wiedergabe.");
  await page.getByLabel("Nachricht senden", { exact: true }).click();
  await expect(page.getByRole("button", { name: "Nachricht vorlesen", exact: true })).toHaveCount(2);
  const first = page.getByRole("button", { name: "Nachricht vorlesen", exact: true }).first();
  await first.click();
  await expect(page.getByRole("button", { name: "Vorlesen pausieren" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as any).speechTest.spoken.length)).toBe(1);
  await page.getByRole("button", { name: "Vorlesen pausieren" }).click();
  await expect(page.getByRole("button", { name: "Vorlesen fortsetzen" })).toBeVisible();
  await page.getByRole("button", { name: "Vorlesen fortsetzen" }).click();
  await expect.poll(() => page.evaluate(() => (window as any).speechTest.resumes)).toBe(1);
  await page.getByRole("button", { name: "Nachricht vorlesen", exact: true }).first().click();
  await expect(page.getByRole("button", { name: "Vorlesen beenden" })).toHaveCount(1);
  await page.getByRole("button", { name: "Vorlesen beenden" }).click();
  await expect(page.getByRole("button", { name: "Vorlesen beenden" })).toHaveCount(0);
  await page.getByRole("button", { name: "Nachricht vorlesen", exact: true }).first().click();
  await page.getByLabel("Zurück zu den Chats").click();
  await expect.poll(() => page.evaluate(() => (window as any).speechTest.current)).toBeNull();
});
test("voice and pace persist and apply to the spoken preview", async ({ page }) => {
  await enter(page);
  await page.getByRole("button", { name: "Einstellungen", exact: true }).click();
  await page.getByRole("button", { name: "Vorlesen", exact: true }).click();
  await page.getByLabel("Stimme", { exact: true }).selectOption("de-other");
  await page.getByLabel("Sprechtempo", { exact: true }).selectOption("0.85");
  await page.getByRole("button", { name: "Stimme anhören" }).click();
  await expect.poll(() => page.evaluate(() => (window as any).speechTest.current?.rate)).toBe(.85);
  expect(await page.evaluate(() => (window as any).speechTest.current.voice.voiceURI)).toBe("de-other");
  await page.reload();
  await page.getByRole("button", { name: "Einstellungen", exact: true }).click();
  await page.getByRole("button", { name: "Vorlesen", exact: true }).click();
  await expect(page.getByLabel("Stimme", { exact: true })).toHaveValue("de-other");
  await expect(page.getByLabel("Sprechtempo", { exact: true })).toHaveValue("0.85");
});
test("reading controls fit every theme with large text and in landscape", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await enter(page);
  await page.getByRole("button", { name: "Chats", exact: true }).click();
  await page.locator("button.chat-row").filter({ hasText: "Mira" }).first().click();
  await page.getByRole("button", { name: "Nachricht vorlesen", exact: true }).first().click();
  for (const theme of ["dark", "light"]) for (const design of ["aurora", "studio", "orbit", "botanik", "blueprint", "pop"]) {
    await page.evaluate(({ theme, design }) => Object.assign(document.documentElement.dataset, { theme, design, text: "large" }), { theme, design });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(361);
    const controls = page.locator(".message-actions").filter({ has: page.getByRole("button", { name: "Vorlesen beenden" }) });
    await controls.scrollIntoViewIfNeeded();
    await expect(controls.getByRole("button", { name: "Vorlesen beenden" })).toBeInViewport();
    if (design === "aurora") await page.screenshot({ path: `verification/reading/${theme}-chat.png`, animations: "disabled" });
  }
  await page.getByLabel("Zurück zu den Chats").click();
  await page.getByRole("button", { name: "Einstellungen", exact: true }).click();
  await page.getByRole("button", { name: "Vorlesen", exact: true }).click();
  await page.setViewportSize({ width: 800, height: 360 });
  await page.getByRole("button", { name: "Stimme anhören" }).scrollIntoViewIfNeeded();
  await expect(page.getByRole("button", { name: "Stimme anhören" })).toBeInViewport();
  await page.screenshot({ path: "verification/reading/landscape-settings.png", animations: "disabled" });
});
