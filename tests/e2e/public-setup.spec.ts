import { test, expect } from "@playwright/test";
import { goToServerSetup } from "./setup";

const fixture = "http://127.0.0.1:19889";
test.beforeEach(async ({ request }) => {
  await request.post(fixture + "/__test/reset");
});

test("Öffentlicher Erststart hat keine Zugangsdaten und kontaktiert keinen Server", async ({
  page,
}) => {
  const origins = new Set<string>();
  page.on("request", (request) => origins.add(new URL(request.url()).origin));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Willkommen", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Serveradresse")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Einrichtung starten", exact: true })
    .click();
  await expect(page.getByRole("radio", { name: "Deutsch" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await page.getByRole("button", { name: "Weiter", exact: true }).click();
  await expect(page.locator(".setup-notices")).toContainText(
    "kein offizielles OpenTeam-Produkt",
  );
  await expect(page.locator(".setup-notices")).toContainText("keine Tracker");
  await expect(page.locator(".setup-notices")).toContainText("GPL-3.0");
  await expect(
    page.getByRole("button", { name: "Verstanden und weiter" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Verstanden und weiter" }).click();
  await expect(page.locator(".setup")).toContainText("eigenen Linux-Server");
  await expect(page.locator(".setup")).toContainText(
    "lädt die App von deinem Server",
  );
  await page.getByRole("button", { name: "Mein Server ist bereit" }).click();
  await expect(page.getByLabel("Serveradresse")).toHaveValue("");
  await expect(page.getByLabel("Benutzername", { exact: true })).toHaveValue(
    "",
  );
  await expect(page.getByLabel("Passwort", { exact: true })).toHaveValue("");
  await page.waitForLoadState("networkidle");
  expect([...origins]).toEqual(["http://127.0.0.1:5179"]);
  expect(
    await page.evaluate(() => sessionStorage.getItem("ot:session")),
  ).toBeNull();
  await page.reload();
  await expect(page.getByLabel("Serveradresse")).toHaveValue("");
  await expect(
    page.getByRole("heading", { name: "Willkommen", exact: true }),
  ).toHaveCount(0);
});

test("Abmelden entfernt Sitzung und erlaubt einen anderen Server", async ({
  page,
}) => {
  await page.goto("/");
  await goToServerSetup(page);
  await page.getByLabel("Serveradresse").fill(fixture);
  await page.getByLabel("Benutzername", { exact: true }).fill("tester");
  await page.getByLabel("Passwort", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Mit meinem Team verbinden" }).click();
  await page
    .getByRole("button", { name: "Einstellungen", exact: true })
    .click();
  await page.getByRole("button", { name: /^Server/ }).click();
  await expect(page.locator(".server-details")).toContainText(fixture);
  await page.getByRole("button", { name: "Abmelden", exact: true }).click();
  await page
    .getByRole("dialog", { name: "Vom Server abmelden?" })
    .getByRole("button", { name: "Bestätigen", exact: true })
    .click();
  await expect(page.getByLabel("Serveradresse")).toHaveValue("");
  await expect(page.getByLabel("Passwort", { exact: true })).toHaveValue("");
  expect(
    await page.evaluate(() => sessionStorage.getItem("ot:session")),
  ).toBeNull();

  const second = "https://second.example.test";
  const calls: string[] = [];
  await page.route(second + "/**", async (route) => {
    calls.push(route.request().url());
    const url = new URL(route.request().url());
    const response = await route.fetch({
      url: fixture + url.pathname + url.search,
    });
    await route.fulfill({ response });
  });
  await page.getByLabel("Serveradresse").fill(second);
  await page.getByLabel("Benutzername", { exact: true }).fill("tester");
  await page.getByLabel("Passwort", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Mit meinem Team verbinden" }).click();
  await page
    .getByRole("button", { name: "Einstellungen", exact: true })
    .click();
  await page.getByRole("button", { name: /^Server/ }).click();
  await expect(page.locator(".server-details")).toContainText(second);
  expect(calls.some((url) => url.endsWith("/api/auth/login"))).toBe(true);
  const session = await page.evaluate(() =>
    JSON.parse(sessionStorage.getItem("ot:session")!),
  );
  expect(session.baseUrl).toBe(second);
  expect(session.password).toBeUndefined();
  await page.unrouteAll({ behavior: "wait" });
});

test("Sprachwahl bleibt erhalten; vorhandenes Modell wird gelesen und nicht überschrieben", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Einrichtung starten", exact: true })
    .click();
  await page.getByRole("radio", { name: "English" }).click();
  await expect(
    page.getByRole("heading", { name: "Select language" }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Welcome", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Start setup", exact: true }).click();
  await expect(page.getByRole("radio", { name: "English" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page
    .getByRole("button", { name: "Understood, continue", exact: true })
    .click();
  await page
    .getByRole("button", { name: "My server is ready", exact: true })
    .click();
  await page.getByLabel("Server address").fill(fixture);
  await page.getByLabel("Username", { exact: true }).fill("tester");
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Connect to my team" }).click();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page
    .getByRole("button", { name: "Model & Provider", exact: true })
    .click();
  await expect(page.locator(".model-name")).toHaveText("fixture-model");
  await expect(page.locator(".model-overview")).toContainText("Testanbieter");
  const state = await (await request.get(fixture + "/__test/state")).json();
  expect(
    state.requests.some(
      (r: any) => r.path === "/api/v0/server-settings" && r.method === "GET",
    ),
  ).toBe(true);
  expect(
    state.requests.filter(
      (r: any) =>
        r.method !== "GET" &&
        /server-settings|model-control|reply-preferences/.test(r.path),
    ),
  ).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.lang)).toBe("en");
});

test("Einrichtungshilfe überlagert die Seite und öffnet nur ausdrücklich gewählte Links", async ({
  page,
}) => {
  await page.addInitScript(() => {
    (window as any).opened = [];
    window.open = ((url: unknown) => {
      (window as any).opened.push(String(url));
      return null;
    }) as typeof window.open;
  });
  await page.goto("/");
  const before = await page.locator(".setup-card").boundingBox();
  await page.getByRole("button", { name: "Hilfe zur Einrichtung" }).click();
  await expect(page.getByRole("dialog")).toContainText("GitHub Issues");
  expect(await page.locator(".setup-card").boundingBox()).toEqual(before);
  await page.getByRole("button", { name: "GitHub Issues öffnen" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Hilfe zur Einrichtung" }),
  ).toBeFocused();
  await page
    .getByRole("button", { name: "Einrichtung starten", exact: true })
    .click();
  await page.getByRole("button", { name: "Weiter", exact: true }).click();
  await page.getByRole("button", { name: "Support & Fehler melden" }).click();
  await goToServerSetup(page);
  await page.getByRole("button", { name: "Zurück", exact: true }).click();
  await page
    .getByRole("button", { name: "Offizielle Serveranleitung öffnen" })
    .click();
  expect(await page.evaluate(() => (window as any).opened)).toEqual([
    "https://github.com/DenkFrequenz/OpenTeamMobile/issues",
    "https://github.com/DenkFrequenz/OpenTeamMobile/issues",
    "https://openteam.so/docs",
  ]);
  await page.getByRole("button", { name: "Hilfe zur Einrichtung" }).click();
  await expect(page.getByRole("dialog")).toContainText("server-extension");
  await page
    .locator(".sheet-help-backdrop")
    .click({ position: { x: 4, y: 4 } });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await goToServerSetup(page);
  await page.getByLabel("Serveradresse").fill(fixture);
  await page.getByLabel("Benutzername", { exact: true }).fill("tester");
  await page.getByLabel("Passwort", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Mit meinem Team verbinden" }).click();
  await expect(page.locator(".workspace-hero")).toBeVisible();
  await page
    .getByRole("button", { name: "Einstellungen", exact: true })
    .click();
  await page.getByRole("button", { name: "Über Open Team Mobile" }).click();
  await page.locator(".about-support").click();
  expect(await page.evaluate(() => (window as any).opened)).toEqual([
    "https://github.com/DenkFrequenz/OpenTeamMobile/issues",
    "https://github.com/DenkFrequenz/OpenTeamMobile/issues",
    "https://openteam.so/docs",
    "https://github.com/DenkFrequenz/OpenTeamMobile/issues",
  ]);
});

test("Alle Einrichtungsschritte bleiben schmal, groß gesetzt und im Querformat bedienbar", async ({
  page,
}) => {
  await page.goto("/");
  const controls = [
    "Einrichtung starten",
    "Weiter",
    "Verstanden und weiter",
    "Mein Server ist bereit",
  ];
  for (let step = 0; step < 5; step++) {
    for (const viewport of [
      { width: 360, height: 800 },
      { width: 800, height: 360 },
    ]) {
      await page.setViewportSize(viewport);
      for (const theme of ["dark", "light"]) {
        await page.evaluate((theme) => {
          document.documentElement.dataset.text = "large";
          document.documentElement.dataset.theme = theme;
          document.documentElement.dataset.design =
            theme === "light" ? "botanik" : "aurora";
        }, theme);
        await expect(page.locator(".setup")).toHaveAttribute(
          "data-step",
          String(step),
        );
        expect(
          await page
            .locator(".setup")
            .evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
        ).toBe(true);
        const card = await page.locator(".setup-card").boundingBox();
        expect(card!.width).toBeLessThanOrEqual(viewport.width - 30);
        const action = page.getByRole("button", {
          name: step === 4 ? "Mit meinem Team verbinden" : controls[step],
          exact: true,
        });
        await action.scrollIntoViewIfNeeded();
        await expect(action).toBeInViewport();
        if (viewport.width === 360)
          await page.screenshot({
            path: `verification/setup/step-${step}-${theme}.png`,
            fullPage: true,
          });
      }
    }
    if (step < 4)
      await page
        .getByRole("button", { name: controls[step], exact: true })
        .click();
  }
});
