import { goToServerSetup } from "./setup";
import { test, expect } from "@playwright/test";
import { SharedVault } from "../../server-extension/shared-vault";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const fixture = "http://127.0.0.1:19889";
let vaultDirectory: string;
test.afterEach(() => {
  if (vaultDirectory) rmSync(vaultDirectory, { recursive: true, force: true });
});
test("Tresor: Anlegen, maskierte Übersicht, Anzeigen, Ändern und endgültiges Löschen", async ({
  page,
  request,
}) => {
  await request.post(fixture + "/__test/reset");
  vaultDirectory = mkdtempSync(join(tmpdir(), "openteam-vault-ui-"));
  const vault = new SharedVault(vaultDirectory);
  await page.route("**/api/v0/private-vault**", async (route) => {
    const req = route.request(),
      method = req.method(),
      path = new URL(req.url()).pathname;
    try {
      if (method === "GET")
        return route.fulfill({ json: { entries: vault.list() } });
      const id = path.split("/")[4];
      if (path.endsWith("/reveal"))
        return route.fulfill({ json: vault.reveal(id) });
      if (method === "DELETE")
        return route.fulfill({
          json: vault.remove(id, req.postDataJSON().revision),
        });
      return route.fulfill({
        json: vault.save(req.postDataJSON(), method === "PUT" ? id : undefined),
      });
    } catch (error: any) {
      return route.fulfill({
        status: error.status ?? 500,
        json: { error: error.message },
      });
    }
  });
  await page.goto("/");
  await goToServerSetup(page);
  await page.getByLabel("Serveradresse").fill(fixture);
  await page.getByLabel("Benutzername", { exact: true }).fill("tester");
  await page.getByLabel("Passwort", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Mit meinem Team verbinden" }).click();
  await page
    .getByRole("button", { name: "Einstellungen", exact: true })
    .click();
  await page.getByRole("button", { name: /Gemeinsamer Tresor/ }).click();
  await page.getByRole("button", { name: "Zugang", exact: true }).click();
  await page.getByLabel("Bezeichnung", { exact: true }).fill("Reiseportal");
  await page
    .getByLabel("Webadresse", { exact: true })
    .fill("https://example.com");
  await page.getByLabel("Benutzername", { exact: true }).fill("test-user");
  await page
    .getByLabel("Passwort", { exact: true })
    .fill("synthetic-secret-789");
  await page
    .getByRole("button", { name: "Auf dem Server speichern", exact: true })
    .click();
  await expect(page.locator(".vault-row")).toContainText("Reiseportal");
  await expect(page.locator(".vault-page")).not.toContainText(
    "synthetic-secret-789",
  );
  expect(vault.reveal(vault.list()[0].id).fields.password).toBe(
    "synthetic-secret-789",
  );
  expect(
    await page.evaluate(
      () => JSON.stringify(sessionStorage) + JSON.stringify(localStorage),
    ),
  ).not.toContain("synthetic-secret-789");
  await page.screenshot({ path: "verification/computer/vault.png" });
  await page.locator(".vault-row").click();
  await expect(page.getByLabel("Passwort", { exact: true })).toHaveAttribute(
    "type",
    "password",
  );
  await page
    .getByRole("button", { name: "Werte anzeigen", exact: true })
    .click();
  await expect(page.getByLabel("Passwort", { exact: true })).toHaveAttribute(
    "type",
    "text",
  );
  await expect(page.getByLabel("Passwort", { exact: true })).toHaveValue(
    "synthetic-secret-789",
  );
  await page.getByRole("button", { name: "Löschen", exact: true }).click();
  await page
    .getByRole("button", { name: "Endgültig löschen", exact: true })
    .click();
  await expect(page.locator(".vault-row")).toHaveCount(0);
  expect(vault.list()).toHaveLength(0);
});
test("Zahlungskarte: freiwillige CVC maskieren, speichern, ändern und entfernen", async ({
  page,
  request,
}) => {
  await request.post(fixture + "/__test/reset");
  vaultDirectory = mkdtempSync(join(tmpdir(), "openteam-vault-ui-"));
  const vault = new SharedVault(vaultDirectory);
  await page.route("**/api/v0/private-vault**", async (route) => {
    const req = route.request(),
      method = req.method(),
      path = new URL(req.url()).pathname;
    try {
      if (method === "GET")
        return route.fulfill({ json: { entries: vault.list() } });
      const id = path.split("/")[4];
      if (path.endsWith("/reveal"))
        return route.fulfill({ json: vault.reveal(id) });
      return route.fulfill({
        json: vault.save(req.postDataJSON(), method === "PUT" ? id : undefined),
      });
    } catch (error: any) {
      return route.fulfill({
        status: error.status ?? 500,
        json: { error: error.message },
      });
    }
  });
  await page.goto("/");
  await goToServerSetup(page);
  await page.getByLabel("Serveradresse").fill(fixture);
  await page.getByLabel("Benutzername", { exact: true }).fill("tester");
  await page.getByLabel("Passwort", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Mit meinem Team verbinden" }).click();
  await page
    .getByRole("button", { name: "Einstellungen", exact: true })
    .click();
  await page.getByRole("button", { name: /Gemeinsamer Tresor/ }).click();
  await page
    .getByRole("button", { name: "Zahlungskarte", exact: true })
    .click();
  await page.getByLabel("Bezeichnung", { exact: true }).fill("Testkarte");
  await page.getByLabel("Karteninhaber", { exact: true }).fill("Test Person");
  await page
    .getByLabel("Kartennummer", { exact: true })
    .fill("4242424242424242");
  await page.getByLabel("Gültig bis – Monat", { exact: true }).fill("12");
  await page.getByLabel("Gültig bis – Jahr", { exact: true }).fill("2030");
  const cvc = page.getByLabel("CVC/CVV (optional)", { exact: true });
  await expect(cvc).not.toHaveAttribute("required");
  await expect(cvc).toHaveAttribute("type", "password");
  await page
    .getByRole("button", { name: "Auf dem Server speichern", exact: true })
    .click();
  await expect(page.locator(".vault-row")).toContainText("Testkarte");
  expect(vault.reveal(vault.list()[0].id).fields.cvc).toBeUndefined();
  for (const value of ["012", "0042", ""]) {
    await page.locator(".vault-row").click();
    await expect(cvc).toHaveAttribute("type", "password");
    await cvc.fill(value);
    await page
      .getByRole("button", { name: "Werte anzeigen", exact: true })
      .click();
    await expect(cvc).toHaveAttribute("type", "text");
    await expect(cvc).toHaveValue(value);
    await page
      .getByRole("button", { name: "Werte verbergen", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Auf dem Server speichern", exact: true })
      .click();
    await expect(
      page.getByRole("heading", {
        name: "Zahlungskarte bearbeiten",
        exact: true,
      }),
    ).toHaveCount(0);
    const saved = vault.reveal(vault.list()[0].id);
    expect(saved.fields.cvc).toBe(value || undefined);
    if (value) {
      await expect(page.locator(".vault-page")).not.toContainText(value);
      expect(
        await page.evaluate(
          () => JSON.stringify(sessionStorage) + JSON.stringify(localStorage),
        ),
      ).not.toContain(value);
    }
  }
  await page.locator(".vault-row").click();
  await expect(cvc).toHaveValue("");
  await cvc.fill("ab");
  await page
    .getByRole("button", { name: "Auf dem Server speichern", exact: true })
    .click();
  await expect(cvc).toBeVisible();
  expect(
    await cvc.evaluate((el: HTMLInputElement) => el.validity.patternMismatch),
  ).toBe(true);
  expect(vault.reveal(vault.list()[0].id).fields.cvc).toBeUndefined();
});
