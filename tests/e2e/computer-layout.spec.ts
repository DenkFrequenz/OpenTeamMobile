import { goToServerSetup } from "./setup";
import { test, expect } from "@playwright/test";
const fixture = "http://127.0.0.1:19889";
test.use({ reducedMotion: "reduce" });
test.beforeEach(async ({ page, request }) => {
  await request.post(fixture + "/__test/reset");
  await page.goto("/");
  await goToServerSetup(page);
  await page.getByLabel("Serveradresse").fill(fixture);
  await page.getByLabel("Benutzername", { exact: true }).fill("tester");
  await page.getByLabel("Passwort", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Mit meinem Team verbinden" }).click();
  await page.getByRole("button", { name: "Team", exact: true }).click();
});
test("Computer nutzt Hoch- und Querformat, behält Steuerung und gibt sie beim Schließen frei", async ({
  page,
  request,
}) => {
  await page.getByLabel("Computer von Mira", { exact: true }).click();
  await expect(page.getByText("Live-Ansicht", { exact: true })).toBeVisible();
  await expect(page.locator(".computer-viewer")).toHaveCSS(
    "border-radius",
    "0px",
  );
  const portrait = await page.locator(".computer-viewer").boundingBox();
  expect(portrait?.height).toBe(896);
  expect(portrait?.width).toBe(414);
  await page.screenshot({ path: "verification/computer/portrait.png" });
  await page.getByRole("button", { name: "Übernehmen", exact: true }).click();
  await expect(
    page.getByText("Du steuerst den Computer", { exact: true }),
  ).toBeVisible();
  await page.setViewportSize({ width: 896, height: 414 });
  await expect(
    page.getByRole("button", { name: "Hochformat", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".screen-canvas canvas")).toBeVisible();
  expect(
    (await page.locator(".computer-stage").boundingBox())!.width,
  ).toBeGreaterThan(800);
  await page.screenshot({ path: "verification/computer/landscape.png" });
  await page.getByRole("button", { name: "Tastatur", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "Computertastatur" }),
  ).toBeVisible();
  await page
    .getByRole("dialog", { name: "Computertastatur" })
    .getByLabel("Schließen", { exact: true })
    .click();
  await page.getByLabel("Bildschirmoptionen", { exact: true }).click();
  await page
    .getByRole("button", { name: "Neu verbinden", exact: true })
    .click();
  await expect(
    page.getByText("Du steuerst den Computer", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Schließen", { exact: true }).click();
  expect(
    (await (await request.get(fixture + "/__test/state")).json()).control,
  ).toBeNull();
});
test("Agentenprofil ist eine eigene Seite mit klaren Funktionen und vollständig lesbaren Anweisungen", async ({
  page,
}) => {
  await page.getByLabel("Profil von Mira", { exact: true }).click();
  await expect(page.locator(".agent-profile")).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Profil & Anweisungen/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Gedächtnis Gespeichertes/ }),
  ).toBeVisible();
  await page.screenshot({ path: "verification/computer/profile.png" });
  await page
    .getByRole("button", { name: "Computer von Mira öffnen", exact: true })
    .click();
  await expect(page.getByText("Live-Ansicht", { exact: true })).toBeVisible();
  await page
    .locator(".computer-viewer")
    .getByLabel("Schließen", { exact: true })
    .click();
  await expect(page.locator(".agent-profile")).toBeVisible();
  await page.getByRole("button", { name: /Profil & Anweisungen/ }).click();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("Mira");
});
