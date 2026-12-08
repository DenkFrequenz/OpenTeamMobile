import { goToServerSetup } from "./setup";
import { test, expect } from "@playwright/test";

test.beforeEach(async ({ request }) => {
  await request.post("http://127.0.0.1:19889/__test/reset");
});

for (const failure of ["pending", "rejected", "flush-pending"] as const) {
  test(`Anmeldung startet trotz ${failure} Videodecoder-Prüfung`, async ({
    page,
  }) => {
    await page.addInitScript((mode) => {
      Object.defineProperty(window, "VideoDecoder", {
        configurable: true,
        value: class {
          static isConfigSupported() {
            if (mode === "rejected")
              return Promise.reject(new Error("Decoder unavailable"));
            if (mode === "flush-pending")
              return Promise.resolve({ supported: true });
            return new Promise(() => {});
          }
          configure() {}
          decode() {}
          flush() {
            return new Promise(() => {});
          }
          close() {}
        },
      });
    }, failure);
    await page.goto("/");
    await goToServerSetup(page);
    await expect(page.getByLabel("Serveradresse")).toBeVisible({
      timeout: 5000,
    });
    await goToServerSetup(page);
    await page.getByLabel("Serveradresse").fill("https://team.example.org");
    await expect(page.getByLabel("Serveradresse")).toHaveValue(
      "https://team.example.org",
    );
    await expect(
      page.getByRole("button", { name: "Mit meinem Team verbinden" }),
    ).toBeVisible();
    await goToServerSetup(page);
    await page.getByLabel("Serveradresse").fill("http://127.0.0.1:19889");
    await page.getByLabel("Benutzername", { exact: true }).fill("tester");
    await page.getByLabel("Passwort", { exact: true }).fill("test-password");
    await page
      .getByRole("button", { name: "Mit meinem Team verbinden" })
      .click();
    await page.getByRole("button", { name: "Chats", exact: true }).click();
    await page.locator(".chat-row").filter({ hasText: "Mira" }).click();
    await page
      .getByRole("button", { name: "Computer öffnen", exact: true })
      .click();
    await expect(page.getByText("Live-Ansicht", { exact: true })).toBeVisible();
    await expect(page.locator(".screen-canvas canvas")).toBeVisible();
  });
}

test("Ein fehlerhaftes App-Modul lässt eine bedienbare Startansicht zurück", async ({
  page,
}) => {
  await page.route(
    /\/(src\/main\.tsx|assets\/index-[^/]+\.js)(\?.*)?$/,
    (route) =>
      route.fulfill({
        contentType: "application/javascript",
        body: "throw new Error('test module failure')",
      }),
  );
  await page.goto("/");
  await expect(
    page.getByText(
      "Die App konnte nicht gestartet werden. Bitte lade sie erneut.",
    ),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "App neu laden" })).toBeVisible();
  await page.unrouteAll();
  await page.getByRole("link", { name: "App neu laden" }).click();
  await goToServerSetup(page);
  await expect(page.getByLabel("Serveradresse")).toBeVisible();
});
