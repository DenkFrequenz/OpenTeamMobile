import { goToServerSetup } from "./setup";
import { test, expect, type Page } from "@playwright/test";
const fixture = "http://127.0.0.1:19889";
async function login(page: Page) {
  await page.goto("/");
  await goToServerSetup(page);
  await page.getByLabel("Serveradresse").fill(fixture);
  await page.getByLabel("Benutzername", { exact: true }).fill("tester");
  await page.getByLabel("Passwort", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Mit meinem Team verbinden" }).click();
}
test.beforeEach(async ({ request }) => { await request.post(fixture + "/__test/reset"); });

test("voice language choices follow the model and retain manual entry", async ({ page }) => {
  await page.route("**/transcription/languages?*", route => route.fulfill({ json: {
    languages: new URL(route.request().url()).searchParams.get("model") === "whisper-1" ? ["de", "en", "pl"] : ["de", "fi"],
  } }));
  await login(page);
  await page.getByRole("button", { name: "Einstellungen", exact: true }).click();
  await page.getByRole("button", { name: /APIs & Verbindungen/ }).click();
  await page.getByRole("button", { name: "Verbindung hinzufügen", exact: true }).click();
  await page.getByRole("button", { name: /OpenAI · Sprache/ }).click();
  const language = page.getByLabel("Sprache", { exact: true });
  await expect(language.locator('option[value="pl"]')).toHaveText("Polnisch");
  await language.selectOption("pl");
  await page.getByLabel("Sprachmodell", { exact: true }).fill("gpt-4o-transcribe");
  await expect(language.locator('option[value="fi"]')).toHaveText("Finnisch");
  await expect(language).toHaveValue("pl");
  await expect(language.locator('option[value="en"]')).toHaveCount(0);
  await language.selectOption("__custom__");
  await page.getByLabel("Sprachcode", { exact: true }).fill("de-CH");
  await page.getByLabel("Spracherkennung aktivieren", { exact: true }).uncheck();
  const saved = page.waitForRequest(r => r.method() === "PUT" && r.url().endsWith("/transcription"));
  await page.getByRole("button", { name: "Speichern", exact: true }).click();
  expect((await saved).postDataJSON().language).toBe("de-CH");
});

test("integration account details and new marketplace entries remain usable", async ({ page }) => {
  let expired = false;
  const connection = () => ({ id: "github", name: "GitHub", alias: "default", connectorKey: "github", pluginKey: "github",
    revision: "1", auth: "token", transport: "http", status: expired ? "needs_auth" : "ready", tools: [],
    statusMessage: expired ? "Session expired" : null, accountDetails: { method: "Access token", verifiedIdentity: "@tester", canCheck: true } });
  await page.route("**/api/v0/plugins", route => route.fulfill({ json: {
    catalog: ["Home Assistant", "X"].map(name => ({ key: name, name, description: "Official connector", publisher: "OpenTeam", category: "tools", installed: false, setupFields: [] })),
    installs: [{ id: "install", pluginKey: "github", name: "GitHub", description: "Code", status: "installed", connections: [connection()] }], botCount: 3, activity: [],
  } }));
  await page.route("**/github/check-account", route => { expired = true; return route.fulfill({ json: connection() }); });
  await login(page);
  await page.getByRole("button", { name: "Einstellungen", exact: true }).click();
  await page.getByRole("button", { name: /MCP & Konnektoren/ }).click();
  await expect(page.getByRole("button", { name: "Home Assistant einrichten" })).toBeVisible();
  await expect(page.getByRole("button", { name: "X einrichten" })).toBeVisible();
  await page.locator(".connection-row").click();
  await expect(page.locator(".account-details")).toContainText("@tester");
  await page.getByRole("button", { name: "Konto prüfen" }).click();
  await expect(page.getByRole("status")).toContainText("Bitte melde dich erneut");
  await expect(page.getByRole("button", { name: "Konto prüfen" })).toHaveCount(0);
});

test("image cards request a small preview and open the original on demand", async ({ page, request }) => {
  const id = "a".repeat(64), seen: string[] = [];
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=", "base64");
  await page.route(`**/assets/${id}**`, route => {
    seen.push(new URL(route.request().url()).pathname);
    return route.fulfill({ contentType: "image/png", body: png });
  });
  await login(page);
  await page.getByRole("button", { name: "Chats", exact: true }).click();
  await page.locator(".chat-row").filter({ hasText: "Mira" }).click();
  await request.post(fixture + "/__test/inject", { data: { metadata: { attachments: [
    { assetId: id, fileName: "photo.png", mimeType: "image/png", byteSize: 5000000, kind: "image" },
  ] } } });
  const card = page.locator(".file-card");
  await expect(card.locator("img")).toBeVisible();
  expect(seen).toEqual([`/api/v0/assets/${id}/preview`]);
  await card.click();
  await expect(page.locator(".file-preview img")).toBeVisible();
  expect(seen).toEqual([`/api/v0/assets/${id}/preview`, `/api/v0/assets/${id}`]);
});
