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
  await page.getByLabel("Computer von Mira", { exact: true }).click();
  await page.getByLabel("Bildschirmoptionen", { exact: true }).click();
});

test("Neustart und Reset erfordern Bestätigung und sperren Eingaben bis der Computer bereit ist", async ({
  page,
  request,
}) => {
  const posts = async () =>
    (
      await (await request.get(fixture + "/__test/state")).json()
    ).requests.filter(
      (r: any) => r.path === "/api/computer-lifecycle" && r.method === "POST",
    );
  await expect(
    page.getByRole("button", { name: "Neu starten", exact: true }),
  ).toBeEnabled();
  await page.screenshot({ path: "verification/lifecycle/options.png" });
  await page.getByRole("button", { name: "Zurücksetzen", exact: true }).click();
  await expect(
    page.getByText(/Arbeitsdateien, Downloads, Browserdaten/),
  ).toBeVisible();
  await page.getByRole("button", { name: "Abbrechen", exact: true }).click();
  expect(await posts()).toHaveLength(0);
  await page.getByRole("button", { name: "Neu starten", exact: true }).click();
  await page
    .getByRole("button", { name: "Jetzt neu starten", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Zurücksetzen", exact: true }),
  ).toBeDisabled();
  await expect(page.locator(".screen-canvas")).toHaveAttribute("inert", "");
  await expect(
    page.getByText("Der Computer wurde neu gestartet.", { exact: true }),
  ).toBeVisible({ timeout: 10000 });
  expect((await posts())[0].body).toMatchObject({
    action: "restart",
    confirmation: "shared-computer",
  });
  await page.getByRole("button", { name: "Zurücksetzen", exact: true }).click();
  await page.screenshot({ path: "verification/lifecycle/reset-confirm.png" });
  await page
    .getByRole("button", { name: "Jetzt zurücksetzen", exact: true })
    .click();
  await expect(
    page.getByText("Der Computer ist frisch eingerichtet und bereit.", {
      exact: true,
    }),
  ).toBeVisible({ timeout: 10000 });
  expect((await posts())[1].body).toMatchObject({
    action: "reset",
    confirmation: "shared-computer",
  });
});

test("Wartung bleibt auch bei ausgefallenem Bildschirm erreichbar", async ({
  page,
}) => {
  await page.route("**/api/v0/bots/*/screen", (route) =>
    route.fulfill({
      status: 503,
      body: JSON.stringify({ error: { message: "Computer unavailable" } }),
    }),
  );
  await expect(
    page.getByRole("button", { name: "Neu starten", exact: true }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Neu starten", exact: true }).click();
  await page
    .getByRole("button", { name: "Jetzt neu starten", exact: true })
    .click();
  await expect(
    page.getByText("Der Computer wurde neu gestartet.", { exact: true }),
  ).toBeVisible({ timeout: 10000 });
});
