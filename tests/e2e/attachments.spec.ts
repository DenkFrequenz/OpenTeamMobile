import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { goToServerSetup } from "./setup";
const fixture = "http://127.0.0.1:19889";
const file = {
  assetId: "d".repeat(64), fileName: "example-contacts.csv",
  mimeType: "text/csv", byteSize: 33, kind: "text",
};
const bytes = Buffer.from('Name,Kontakt\nBeispiel,Öffentlich\n');
async function login(page: Page) {
  await page.goto("/");
  await goToServerSetup(page);
  await page.getByLabel("Serveradresse").fill(fixture);
  await page.getByLabel("Benutzername", { exact: true }).fill("tester");
  await page.getByLabel("Passwort", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Mit meinem Team verbinden" }).click();
  await page.getByRole("button", { name: "Chats", exact: true }).click();
  await page.locator(".chat-row").filter({ hasText: "Mira" }).click();
}
test.beforeEach(async ({ request }) => { await request.post(fixture + "/__test/reset"); });

test("agent file from history opens and downloads the exact authenticated bytes", async ({ page, request }) => {
  let requests = 0;
  await page.route(`**/assets/${file.assetId}**`, route => {
    requests++;
    expect(route.request().headers().authorization).toMatch(/^Bearer .+/);
    return route.fulfill({ contentType: file.mimeType, body: bytes });
  });
  await request.post(fixture + "/__test/inject", { data: {
    content: file.fileName,
    metadata: { kind: "send-message", type: "attachment", attachment: file },
  } });
  await login(page);
  const card = page.locator(".file-card").filter({ hasText: file.fileName });
  await expect(card).toHaveCount(1);
  await expect(card.locator("strong")).toHaveText(file.fileName);
  await page.screenshot({ path: "verification/attachments-chat.png", fullPage: true });
  await expect(page.locator(".message .markdown").filter({ hasText: file.fileName })).toHaveCount(0);
  await card.click();
  await expect(page.getByRole("button", { name: "Öffnen / teilen", exact: true })).toBeVisible();
  await page.screenshot({ path: "verification/attachments-actions.png", fullPage: true });
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Speichern", exact: true }).click();
  const saved = await download;
  expect(saved.suggestedFilename()).toBe(file.fileName);
  expect(await readFile((await saved.path())!)).toEqual(bytes);
  expect(requests).toBeGreaterThan(0);
});

test("live agent attachments preserve captions and report download errors", async ({ page, request }) => {
  await page.route(`**/assets/${file.assetId}**`, route => route.fulfill({ status: 404, json: { error: "Not found" } }));
  await login(page);
  await request.post(fixture + "/__test/inject", { data: {
    content: "Hier ist die Kontaktliste.",
    metadata: { kind: "send-message", type: "attachment", attachment: file, attachments: [file] },
  } });
  await expect(page.locator(".message .markdown").getByText("Hier ist die Kontaktliste.", { exact: true })).toBeVisible();
  const card = page.locator(".file-card").filter({ hasText: file.fileName });
  await expect(card).toHaveCount(1);
  await card.click();
  await expect(page.getByText("Datei konnte nicht geladen werden (404).", { exact: true })).toBeVisible();
  await expect(card).toBeEnabled();
});
