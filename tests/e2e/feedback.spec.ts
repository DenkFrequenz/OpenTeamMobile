import { goToServerSetup } from "./setup";
import { test, expect, type Page } from "@playwright/test";
const fixture = "http://127.0.0.1:19889";
test.use({ reducedMotion: "reduce" });
test.beforeEach(async ({ request }) => {
  await request.post(fixture + "/__test/reset");
});
async function enter(page: Page) {
  await page.goto("/");
  await goToServerSetup(page);
  await page.getByLabel("Serveradresse").fill(fixture);
  await page.getByLabel("Benutzername", { exact: true }).fill("tester");
  await page.getByLabel("Passwort", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Mit meinem Team verbinden" }).click();
  await expect(page.locator(".workspace-hero")).toBeVisible();
}
async function nav(page: Page, name: string) {
  await page
    .locator(".bottom-nav")
    .getByRole("button", { name, exact: true })
    .click();
}
test("Langes Drücken archiviert verlustfrei; Wischen öffnet kein Menü", async ({
  page,
  request,
}) => {
  await enter(page);
  await nav(page, "Chats");
  const row = page.locator(".chat-row").filter({ hasText: "Mira" });
  await expect(
    page.locator(".inbox-list").getByRole("button", { name: /löschen/i }),
  ).toHaveCount(0);
  const box = (await row.boundingBox())!;
  await page.mouse.move(box.x + 50, box.y + 30);
  await page.mouse.down();
  await page.mouse.move(box.x + 50, box.y + 55);
  await page.waitForTimeout(600);
  await page.mouse.up();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // A dragged mouse may activate the row; return to its list before the deliberate hold.
  if (await page.getByLabel("Zurück zu den Chats").isVisible())
    await page.getByLabel("Zurück zu den Chats").click();
  await row.dispatchEvent("pointerdown", {
    button: 0,
    isPrimary: true,
    clientX: 50,
    clientY: 100,
  });
  await expect(
    page.getByRole("dialog", { name: "Mira", exact: true }),
  ).toBeVisible();
  await row.dispatchEvent("pointerup", { button: 0, isPrimary: true });
  await page
    .getByRole("button", { name: "Chat archivieren", exact: true })
    .click();
  await expect(row).toHaveCount(0);
  await page.reload();
  await nav(page, "Chats");
  await expect(row).toHaveCount(0);
  await page.getByRole("tab", { name: "Archiv", exact: true }).click();
  await expect(row).toBeVisible();
  await row.focus();
  await page.keyboard.press("Shift+F10");
  await page
    .getByRole("button", { name: "Aus Archiv holen", exact: true })
    .click();
  await page.getByRole("tab", { name: "Alle", exact: true }).click();
  await row.click();
  await expect(page.locator(".message")).toContainText("Guten Morgen");
  const state = await (await request.get(fixture + "/__test/state")).json();
  expect(state.requests.filter((r: any) => r.method === "DELETE")).toHaveLength(
    0,
  );
});
test("Sprachwahl wird auf dem Server gespeichert und übersetzt Menüs ohne Chattexte zu verändern", async ({
  page,
  request,
}) => {
  await enter(page);
  await nav(page, "Einstellungen");
  await page
    .getByRole("button", { name: "Sprache Deutsch", exact: true })
    .click();
  await page.getByRole("radio", { name: "English", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(
    page.getByRole("heading", { name: "Language", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "MCP & Connectors", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "APIs & connections", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Add connection", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Settings", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Shared vault", exact: true }).click();
  await expect(page.getByRole("dialog")).not.toContainText("Zugang hinzufügen");
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page
    .getByRole("button", { name: "Model & Provider", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Change model", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await nav(page, "Chats");
  await expect(
    page.getByRole("heading", { name: "Your chats", exact: true }),
  ).toBeVisible();
  await page.locator(".chat-row").filter({ hasText: "Mira" }).click();
  await expect(page.locator(".message")).toContainText("Guten Morgen");
  await expect(
    page.getByRole("button", { name: "Files", exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: "verification/feedback/chat-english.png" });
  const state = await (await request.get(fixture + "/__test/state")).json();
  expect(
    state.requests.some(
      (r: any) =>
        r.path.endsWith("/reply-preferences") &&
        r.method === "PATCH" &&
        r.body.language === "en",
    ),
  ).toBe(true);
});
test("Eine fehlgeschlagene Sprachänderung meldet den Fehler und lässt die bisherige Sprache bestehen", async ({
  page,
}) => {
  await enter(page);
  await nav(page, "Einstellungen");
  await page
    .getByRole("button", { name: "Sprache Deutsch", exact: true })
    .click();
  await page.route("**/api/v0/reply-preferences", async (route) => {
    if (route.request().method() === "PATCH")
      await route.fulfill({
        status: 503,
        json: {
          error: { message: "Sprache konnte nicht gespeichert werden." },
        },
      });
    else await route.continue();
  });
  await page.getByRole("radio", { name: "English", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("nicht gespeichert");
  await expect(page.locator("html")).toHaveAttribute("lang", "de");
  await expect(
    page.getByRole("radio", { name: "Deutsch", exact: true }),
  ).toHaveAttribute("aria-checked", "true");
});
test("Kompakte Seiten behalten zentrierte Titel, untenliegende Suche und ausgerichtete Symbole", async ({
  page,
}) => {
  await enter(page);
  await expect(page.locator(".workspace-footer svg")).toHaveCount(0);
  for (const name of ["Chats", "Team", "Aufgaben", "Einstellungen"]) {
    await nav(page, name);
    const header = await page.locator(".page-header").boundingBox(),
      title = await page.locator("h1").boundingBox();
    expect(header!.height).toBeLessThan(110);
    expect(Math.abs(title!.x + title!.width / 2 - 207)).toBeLessThan(2);
    expect(
      await page
        .locator(".app-main")
        .evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
    ).toBe(true);
    if (name === "Chats") {
      const search = (await page.locator(".inbox-search-dock").boundingBox())!,
        bar = (await page.locator(".bottom-nav").boundingBox())!;
      expect(bar.y - search.y - search.height).toBeGreaterThanOrEqual(-1);
      expect(search.y).toBeGreaterThan(650);
    }
    if (name === "Einstellungen") {
      const positions = await page
        .locator(".setting-icon")
        .evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().x));
      expect(new Set(positions).size).toBe(1);
    }
    await page.screenshot({ path: "verification/feedback/" + name + ".png" });
  }
  await page
    .getByRole("button", { name: "Über Open Team Mobile", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Open-Source-Lizenzen", exact: true })
    .click();
  await page.evaluate(() => window.dispatchEvent(new Event("ot:back")));
  await expect(
    page.getByRole("dialog", { name: "Über Open Team Mobile", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(1);
});
