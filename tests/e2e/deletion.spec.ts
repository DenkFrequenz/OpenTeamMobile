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
  await page.getByRole("button", { name: "Chats", exact: true }).click();
}
async function openMira(page: Page) {
  await page.locator("button.chat-row").filter({ hasText: "Mira" }).click();
}
async function confirm(page: Page) {
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Für mich löschen", exact: true })
    .click();
}
async function send(page: Page, text: string) {
  await page.getByLabel("Nachricht", { exact: true }).fill(text);
  await page.getByLabel("Nachricht senden", { exact: true }).click();
  await expect(
    page.locator(".message").filter({ hasText: text }),
  ).toBeVisible();
}

test("Einzelnachricht: Abbrechen, löschen, Neuladen und Suche ohne Wiedererscheinen", async ({
  page,
  request,
}) => {
  await enter(page);
  await openMira(page);
  await page.getByLabel("Nachricht für mich löschen", { exact: true }).click();
  await page.getByRole("button", { name: "Abbrechen", exact: true }).click();
  await expect(page.locator(".message")).toContainText("Guten Morgen");
  await page.getByLabel("Nachricht für mich löschen", { exact: true }).click();
  await confirm(page);
  await expect(page.locator(".message")).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".bottom-nav")).toBeAttached();
  await expect(page.locator(".message")).toHaveCount(0);
  await page.getByLabel("Zurück zu den Chats").click();
  await page
    .getByLabel("Chats und Nachrichten durchsuchen")
    .fill("Guten Morgen");
  await expect(page.getByText("Keine Treffer", { exact: true })).toBeVisible();
  const server = await (await request.get(fixture + "/__test/state")).json();
  expect(
    server.snapshot.latestMessages.some((m: any) =>
      m.content.includes("Guten Morgen"),
    ),
  ).toBe(true);
});

test("Verlauf löschen: alter Inhalt bleibt weg, neue Nachrichten funktionieren", async ({
  page,
}) => {
  await enter(page);
  await openMira(page);
  await send(page, "Alt und zu löschen");
  await page.getByLabel("Chat-Menü").click();
  await page
    .getByRole("button", { name: "Chatverlauf löschen", exact: true })
    .click();
  await confirm(page);
  await expect(page.locator(".message")).toHaveCount(0);
  await send(page, "Eine neue Unterhaltung");
  await page.reload();
  await expect(page.locator(".message")).toHaveCount(1);
  await expect(page.locator(".message")).toContainText(
    "Eine neue Unterhaltung",
  );
  await page.screenshot({ path: "verification/deletion/new-conversation.png" });
});

test("Chat entfernen und über Team wieder öffnen behält gelöschten Verlauf bei", async ({
  page,
}) => {
  await enter(page);
  await page
    .locator("button.chat-row")
    .filter({ hasText: "Mira" })
    .click({ button: "right" });
  await page.getByRole("button", { name: "Chat löschen", exact: true }).click();
  await confirm(page);
  await expect(
    page.locator("button.chat-row").filter({ hasText: "Mira" }),
  ).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".bottom-nav")).toBeVisible();
  await page.getByRole("button", { name: "Chats", exact: true }).click();
  await expect(
    page.locator("button.chat-row").filter({ hasText: "Mira" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Team", exact: true }).click();
  await page
    .locator(".agent-card")
    .filter({ hasText: "Mira" })
    .getByRole("button", { name: "Chat öffnen" })
    .click();
  await expect(page.locator(".chat-title")).toContainText("Mira");
  await expect(page.locator(".message")).toHaveCount(0);
  await send(page, "Mira ist weiter erreichbar");
});

test("Alle Verläufe löschen lässt Agenten bestehen und hält Übersicht nach Neustart leer", async ({
  page,
}) => {
  await enter(page);
  await page
    .getByRole("button", { name: "Einstellungen", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Daten & Datenschutz", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Alle Chatverläufe löschen", exact: true })
    .click();
  await confirm(page);
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await page.getByRole("button", { name: "Schließen", exact: true }).click();
  await page.getByRole("button", { name: "Chats", exact: true }).click();
  await expect(page.locator("button.chat-row")).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".bottom-nav")).toBeVisible();
  await page.getByRole("button", { name: "Chats", exact: true }).click();
  await expect(page.locator("button.chat-row")).toHaveCount(0);
  await page.getByRole("button", { name: "Team", exact: true }).click();
  await expect(page.locator(".agent-card")).toHaveCount(3);
});

test("Agent löschen ist sichtbar, Fehler lassen ihn bestehen, leeres Team erlaubt eigenen ersten Agenten", async ({
  page,
  request,
}) => {
  await enter(page);
  await page.getByRole("button", { name: "Team", exact: true }).click();
  await page.route("**/api/v0/bots/mira", async (route) => {
    if (route.request().method() === "DELETE")
      await route.fulfill({
        status: 503,
        json: { error: { message: "Test: Server vorübergehend offline" } },
      });
    else await route.continue();
  });
  await page.getByLabel("Mira löschen", { exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Agent löschen", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText(
    "Löschen nicht abgeschlossen",
  );
  await expect(page.locator(".agent-card")).toHaveCount(3);
  await page.getByRole("button", { name: "Abbrechen", exact: true }).click();
  await page.unroute("**/api/v0/bots/mira");
  for (const name of ["Mira", "Leo", "Nora"]) {
    await page.getByLabel(name + " löschen", { exact: true }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Agent löschen", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  await expect(
    page.getByRole("button", { name: "Ersten Agenten anlegen", exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: "verification/deletion/empty-team.png" });
  await page.reload();
  await expect(page.locator(".bottom-nav")).toBeVisible();
  await page.getByRole("button", { name: "Team", exact: true }).click();
  await page
    .getByRole("button", { name: "Ersten Agenten anlegen", exact: true })
    .click();
  await page.getByLabel("Name", { exact: true }).fill("Mein eigener Agent");
  await page
    .getByRole("button", { name: "Agent anlegen", exact: true })
    .click();
  await expect(page.locator(".agent-card")).toHaveCount(1);
  await expect(page.locator(".agent-card")).toContainText("Mein eigener Agent");
  const server = await (await request.get(fixture + "/__test/state")).json();
  expect(
    server.requests.filter(
      (r: any) => r.method === "DELETE" && r.path.includes("/bots/"),
    ),
  ).toHaveLength(3);
});

test("Dateianhänge gelöschter Nachrichten erscheinen nicht mehr in der Dateiansicht", async ({
  page,
}) => {
  await enter(page);
  await openMira(page);
  await page
    .locator('input[type="file"]')
    .setInputFiles({
      name: "privat.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Inhalt"),
    });
  await send(page, "Datei zum Entfernen");
  await page
    .locator(".message")
    .filter({ hasText: "Datei zum Entfernen" })
    .getByLabel("Nachricht für mich löschen")
    .click();
  await confirm(page);
  await page.getByRole("button", { name: "Dateien", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Noch keine Dateien");
});

test("Chat löschen wartet auf eine noch ausstehende Sendebestätigung", async ({
  page,
}) => {
  await enter(page);
  await openMira(page);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let accepted!: () => void;
  const serverAccepted = new Promise<void>((resolve) => {
    accepted = resolve;
  });
  await page.route(
    "**/api/v0/conversations/conv-mira/messages",
    async (route) => {
      const response = await route.fetch();
      accepted();
      await gate;
      await route.fulfill({ response });
    },
  );
  await page
    .getByLabel("Nachricht", { exact: true })
    .fill("Bestätigung ist noch unterwegs");
  await page.getByLabel("Nachricht senden", { exact: true }).click();
  await serverAccepted;
  await page.getByLabel("Chat-Menü").click();
  await page.getByRole("button", { name: "Chat löschen", exact: true }).click();
  await confirm(page);
  release();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".chat-title")).toHaveCount(0);
  await expect(
    page.locator("button.chat-row").filter({ hasText: "Mira" }),
  ).toHaveCount(0);
});
