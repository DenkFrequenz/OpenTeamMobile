import { test, expect, type Page } from "@playwright/test";
const fixture = "http://127.0.0.1:19889";
const mailbox = (id = "saved-mail", status = "ready") => ({
  id, revision: "1", pluginKey: "email", connectorKey: "email", name: "Email", alias: id,
  transport: "stdio", auth: "none", status, statusMessage: null, instructions: "",
  authorizationUrl: null, oauthRedirectUrl: null, configured: true, canAuthenticate: false,
  command: "bun", tools: [], accountDetails: { method: "IMAP / SMTP", verifiedIdentity: `${id}@example.com` },
});
async function enter(page: Page) {
  await page.goto("/");
  await expect(page.locator(".setup, .login, .bottom-nav").first()).toBeVisible();
  if (await page.locator(".setup").count()) {
    await expect(page.locator(".setup")).not.toHaveAttribute("data-step", "loading");
    for (const [step, name] of [["0", "Einrichtung starten"], ["1", "Weiter"], ["2", "Verstanden und weiter"], ["3", "Mein Server ist bereit"]])
      if (await page.locator(".setup").getAttribute("data-step") === step) await page.getByRole("button", { name, exact: true }).click();
  }
  await page.getByLabel("Serveradresse").fill(fixture);
  await page.getByLabel("Benutzername", { exact: true }).fill("tester");
  await page.getByLabel("Passwort", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Mit meinem Team verbinden" }).click();
  await page.getByRole("button", { name: "Einstellungen", exact: true }).click();
  await page.getByRole("button", { name: /Gemeinsamer Tresor/ }).click();
}
test.beforeEach(async ({ request, page }) => {
  await request.post(fixture + "/__test/reset");
  await page.route("**/api/v0/private-vault", route => route.fulfill({ json: { entries: [] } }));
});
async function accounts(page: Page, get: () => { error?: boolean; values: ReturnType<typeof mailbox>[] }) {
  await page.route(/\/api\/v0\/plugins$/, route => {
    const result = get();
    return result.error ? route.fulfill({ status: 503, json: { error: "Accounts unavailable" } }) : route.fulfill({ json: {
      catalog: [], botCount: 1, activity: [], installs: [{ id: "email", pluginKey: "email", name: "Email", configuredEnvironment: ["EMAIL_PASSWORD"], connections: result.values }],
    } });
  });
}
test("stored mailbox is searchable and opens the same account settings without reading or copying its password", async ({ page }) => {
  await accounts(page, () => ({ values: [mailbox()] }));
  let server = "imap.example.com", saved: any = null;
  const config = () => ({ connectionId: "saved-mail", values: { EMAIL_ADDRESS: "saved-mail@example.com", IMAP_SERVER: server }, configuredSecrets: ["EMAIL_PASSWORD"], fields: [
    { key: "EMAIL_ADDRESS", label: "Email address", type: "string", secret: false },
    { key: "EMAIL_PASSWORD", label: "App password", type: "string", secret: true },
    { key: "IMAP_SERVER", label: "IMAP server", type: "string", secret: false },
  ] });
  await page.route("**/api/v0/plugin-connections/saved-mail/configuration", route => {
    if (route.request().method() === "PUT") { saved = route.request().postDataJSON(); server = saved.values.IMAP_SERVER; }
    return route.fulfill({ json: config() });
  });
  await enter(page);
  await expect(page.getByText("Dein Tresor ist bereit", { exact: true })).toHaveCount(0);
  const row = page.locator(".vault-account-row");
  await expect(row).toContainText("saved-mail@example.com");
  await page.getByPlaceholder("Eintrag suchen").fill("SAVED-MAIL@");
  await expect(row).toHaveCount(1);
  await row.click();
  const password = page.getByPlaceholder("Bereits gespeichert");
  await expect(password).toHaveValue("");
  await expect(password).toHaveAttribute("type", "password");
  await page.getByLabel("IMAP-Server", { exact: true }).fill("new.example.com");
  await page.getByRole("button", { name: "Konfiguration speichern" }).click();
  await expect.poll(() => saved?.values.IMAP_SERVER).toBe("new.example.com");
  expect(saved.secrets).toEqual({});
  await expect(password).toHaveValue("");
  await expect(page.getByLabel("IMAP-Server", { exact: true })).toHaveValue("new.example.com");
  expect(await page.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage))).not.toContain("EMAIL_PASSWORD");
});
test("new agent accounts appear on refresh and disconnected accounts retain their truthful state", async ({ page }) => {
  let values = [mailbox()];
  await accounts(page, () => ({ values }));
  await enter(page);
  await expect(page.locator(".vault-account-row")).toHaveCount(1);
  values = [mailbox(), mailbox("second", "disconnected")];
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.locator(".vault-account-row")).toHaveCount(2);
  await expect(page.locator(".vault-account-row").filter({ hasText: "second@example.com" })).toContainText("Getrennt");
  values = [mailbox("second", "disconnected")];
  await page.getByRole("button", { name: "Aktualisieren", exact: true }).click();
  await expect(page.locator(".vault-account-row")).toHaveCount(1);
  await expect(page.locator(".vault-account-row")).not.toContainText("saved-mail@example.com");
});
test("a failed account fetch is an error, not an empty vault, and account rows fit all designs", async ({ page }) => {
  let error = true;
  await accounts(page, () => ({ values: [mailbox()], error }));
  await enter(page);
  await expect(page.getByText(/Dienstkonten konnten nicht geladen/)).toBeVisible();
  await expect(page.getByText("Dein Tresor ist bereit", { exact: true })).toHaveCount(0);
  error = false;
  await page.getByRole("button", { name: "Aktualisieren", exact: true }).click();
  await expect(page.locator(".vault-account-row")).toHaveCount(1);
  await page.setViewportSize({ width: 360, height: 800 });
  for (const theme of ["dark", "light"]) for (const design of ["aurora", "studio", "orbit", "botanik", "blueprint", "pop"]) {
    await page.evaluate(({ theme, design }) => Object.assign(document.documentElement.dataset, { theme, design, text: "large" }), { theme, design });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(361);
    await expect(page.locator(".vault-account-row")).toBeInViewport();
    if (design === "aurora") await page.screenshot({ path: `verification/vault-accounts/${theme}.png` });
  }
  await page.setViewportSize({ width: 800, height: 360 });
  await page.locator(".vault-account-row").scrollIntoViewIfNeeded();
  await expect(page.locator(".vault-account-row")).toBeInViewport();
  await page.screenshot({ path: "verification/vault-accounts/landscape.png" });
});
