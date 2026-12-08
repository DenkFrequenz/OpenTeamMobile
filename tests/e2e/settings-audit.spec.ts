import { goToServerSetup } from "./setup";
import { test, expect, type Page } from "@playwright/test";
import { SharedVault } from "../../server-extension/shared-vault";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const fixture = "http://127.0.0.1:19889";
async function enter(page: Page) {
  await page.goto("/");
  await goToServerSetup(page);
  await page.getByLabel("Serveradresse").fill(fixture);
  await page.getByLabel("Benutzername", { exact: true }).fill("tester");
  await page.getByLabel("Passwort", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Mit meinem Team verbinden" }).click();
  await page
    .getByRole("button", { name: "Einstellungen", exact: true })
    .click();
}
test.beforeEach(async ({ request }) => {
  await request.post(fixture + "/__test/reset");
});
test("Eigene API: vollständige Konfiguration, Serverdaten und ein zentraler Menüpfad", async ({
  page,
}) => {
  const directory = mkdtempSync(join(tmpdir(), "ot-api-audit-")),
    vault = new SharedVault(directory);
  try {
    await page.route("**/api/v0/private-vault**", async (route) => {
      const r = route.request(),
        path = new URL(r.url()).pathname,
        id = path.split("/")[4];
      try {
        const result =
          r.method() === "GET"
            ? { entries: vault.list() }
            : path.endsWith("/reveal")
              ? vault.reveal(id)
              : r.method() === "DELETE"
                ? vault.remove(id, r.postDataJSON().revision)
                : vault.save(
                    r.postDataJSON(),
                    r.method() === "PUT" ? id : undefined,
                  );
        await route.fulfill({ json: result });
      } catch (e: any) {
        await route.fulfill({ status: 400, json: { error: e.message } });
      }
    });
    await enter(page);
    await expect(
      page.getByRole("button", {
        name: /Weitere API-Schlüssel|Websuche & Webseiten|Spracheingabe/,
      }),
    ).toHaveCount(0);
    await page.getByRole("button", { name: /APIs & Verbindungen/ }).click();
    await expect(
      page.getByRole("button", { name: "Verbindung hinzufügen", exact: true }),
    ).toHaveCount(1);
    await expect(
      page.getByRole("button", { name: "2Captcha einrichten" }),
    ).toHaveCount(0);
    await page
      .getByRole("button", { name: "Verbindung hinzufügen", exact: true })
      .click();
    for (const name of ["Tavily", "Deepgram", "2Captcha", "Eigene API"])
      await expect(
        page.locator(".api-catalog button").filter({ hasText: name }),
      ).toHaveCount(1);
    await page.getByRole("button", { name: /Eigene API Adresse/ }).click();
    await page.getByLabel("Bezeichnung", { exact: true }).fill("Reise-API");
    await page
      .getByLabel("API-Basisadresse", { exact: true })
      .fill("https://travel.example.test:8443/v2");
    await page
      .getByLabel("Authentifizierung", { exact: true })
      .selectOption("header");
    await page.getByLabel("Name des Schlüssel-Headers").fill("X-Access-Key");
    await page
      .getByLabel("API-Schlüssel", { exact: true })
      .fill("synthetic-secret");
    await page
      .getByLabel("Aufgabe dieser API", { exact: true })
      .fill("Verbindungen recherchieren");
    await page
      .getByLabel("Testpfad (GET, optional)", { exact: true })
      .fill("health");
    await page.getByText("Zusätzliche Header", { exact: false }).click();
    await page.getByRole("button", { name: "Header hinzufügen" }).click();
    await page.getByLabel("Headername 1").fill("X-Tenant");
    await page.getByLabel("Headerwert 1").fill("test");
    await page
      .getByRole("button", { name: "Auf dem Server speichern", exact: true })
      .click();
    await expect(
      page.locator(".api-service-row").filter({ hasText: "Reise-API" }),
    ).toBeVisible();
    const entry = vault.list()[0];
    expect(vault.reveal(entry.id).fields).toMatchObject({
      baseUrl: "https://travel.example.test:8443/v2",
      key: "synthetic-secret",
      authName: "X-Access-Key",
      testPath: "health",
      headers: '{"x-tenant":"test"}',
    });
    expect(await page.evaluate(() => document.body.innerText)).not.toContain(
      "synthetic-secret",
    );
    await page.screenshot({ path: "verification/settings/apis.png" });
    await page.getByRole("button", { name: "Zurück", exact: true }).click();
    await page.getByRole("button", { name: /Gemeinsamer Tresor/ }).click();
    await expect(page.locator(".vault-row")).toHaveCount(0);
    await expect(page.locator(".vault-create button")).toHaveCount(2);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
test("Anbieter, geprüfte Modelle, Fallback und getrennte Skills bleiben bedienbar", async ({
  page,
  request,
}) => {
  await enter(page);
  await page.getByRole("button", { name: /Modell & Anbieter/ }).click();
  await page
    .getByRole("button", { name: "Ersatzmodell hinzufügen", exact: true })
    .click();
  await page
    .getByLabel("Modell", { exact: true })
    .selectOption("fixture-backup");
  await page
    .getByRole("button", { name: "Als Ersatzmodell speichern" })
    .click();
  await expect(page.locator(".fallback-list")).toContainText("fixture-backup");
  const state = await (await request.get(fixture + "/__test/state")).json();
  expect(
    state.requests.find((r: any) => r.path.endsWith("/model-control/fallbacks"))
      .body.fallbacks[0].modelId,
  ).toBe("fixture-backup");
  await page.getByRole("button", { name: /Anbieter verwalten/ }).click();
  await page
    .getByRole("button", { name: "Anbieter hinzufügen", exact: true })
    .click();
  await page
    .getByRole("button", { name: /Eigener Anbieter Zum Beispiel/ })
    .click();
  for (const label of [
    "Anbietername",
    "API-Basisadresse",
    "API-Protokoll",
    "API-Schlüssel",
  ])
    await expect(page.getByLabel(label, { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Schließen", exact: true })
    .last()
    .click();
  for (const size of [
    { width: 320, height: 740 },
    { width: 896, height: 414 },
  ]) {
    await page.setViewportSize(size);
    expect(
      await page
        .locator("[role=dialog]")
        .last()
        .evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
    ).toBe(true);
  }
  await page.screenshot({ path: "verification/settings/models-landscape.png" });
  while (
    await page.getByRole("button", { name: "Schließen", exact: true }).count()
  )
    await page
      .getByRole("button", { name: "Schließen", exact: true })
      .last()
      .click();
  await page
    .getByRole("button", { name: "Eigene Skills", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Skill erstellen" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Eigenen MCP verbinden" }),
  ).toHaveCount(0);
  await expect(page.locator(".connection-card")).toHaveCount(0);
  await page.getByRole("button", { name: "Zurück", exact: true }).click();
  await page.getByRole("button", { name: /MCP & Konnektoren/ }).click();
  await expect(
    page.getByRole("button", { name: "Eigenen MCP verbinden" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Skill erstellen" }),
  ).toHaveCount(0);
});
