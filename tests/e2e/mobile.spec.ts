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
  await page.getByRole("button", { name: "Chats", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Deine Chats" }),
  ).toBeVisible();
  await expect(
    page.locator(".chat-row").filter({ hasText: "Mira" }),
  ).toBeVisible();
}
async function openMira(page: Page) {
  await page.locator(".chat-row").filter({ hasText: "Mira" }).click();
  await expect(page.getByLabel("Nachricht", { exact: true })).toBeVisible();
}
test.beforeEach(async ({ request }) => {
  await request.post(`${fixture}/__test/reset`);
});
test("Anmeldung prüft HTTPS, falsche Zugangsdaten und öffnet echtes Serverprotokoll", async ({
  page,
}) => {
  await page.goto("/");
  await goToServerSetup(page);
  await page.getByLabel("Serveradresse").fill("http://public.example.com");
  await page.getByLabel("Benutzername", { exact: true }).fill("tester");
  await page.getByLabel("Passwort", { exact: true }).fill("falsch");
  await page.getByRole("button", { name: "Mit meinem Team verbinden" }).click();
  await expect(page.getByRole("alert")).toContainText("HTTPS");
  await goToServerSetup(page);
  await page.getByLabel("Serveradresse").fill(fixture);
  await page.getByRole("button", { name: "Mit meinem Team verbinden" }).click();
  await expect(page.getByRole("alert")).toContainText("Passwort falsch");
  await page.getByLabel("Passwort", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Mit meinem Team verbinden" }).click();
  await page.getByRole("button", { name: "Chats", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Deine Chats" }),
  ).toBeVisible();
});
test("Einzelchat, Markdown, Datei, Entwurf und Antwortbezug funktionieren", async ({
  page,
  request,
}) => {
  await login(page);
  await openMira(page);
  await expect(
    page.getByRole("heading", { name: "Drei nächste Schritte" }),
  ).toBeVisible();
  await page
    .getByLabel("Nachricht", { exact: true })
    .fill("Bitte prüfe diese Datei.");
  await page.locator("input[type=file]").setInputFiles({
    name: "auftrag.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Projektbudget: 420 Euro"),
  });
  await expect(page.locator(".draft-file")).toContainText("auftrag.txt");
  await page
    .getByRole("button", { name: "Nachricht senden", exact: true })
    .click();
  await expect(page.locator(".message.mine .markdown")).toContainText(
    "Bitte prüfe diese Datei.",
  );
  await page
    .getByLabel("Nachricht", { exact: true })
    .fill("Mein nicht gesendeter Entwurf");
  await page.reload();
  await expect(page.getByLabel("Nachricht", { exact: true })).toHaveValue(
    "Mein nicht gesendeter Entwurf",
  );
  await page
    .locator(".message.theirs")
    .first()
    .getByRole("button", { name: "Auf Nachricht antworten" })
    .click();
  await expect(page.locator(".reply-draft")).toBeVisible();
  await page
    .getByRole("button", { name: "Nachricht senden", exact: true })
    .click();
  const st = await (await request.get(`${fixture}/__test/state`)).json();
  const sent = st.requests.filter((r: any) => r.path.endsWith("/messages"));
  expect(sent[0].body.attachments[0].fileName).toBe("auftrag.txt");
  expect(sent[1].body.replyToMessageId).toBeTruthy();
});
test("Verlorene Empfangsbestätigung erzeugt keine doppelte Nachricht", async ({
  page,
  request,
}) => {
  await login(page);
  await openMira(page);
  await request.post(`${fixture}/__test/drop-next`);
  await page
    .getByLabel("Nachricht", { exact: true })
    .fill("Nur einmal zustellen");
  await page
    .getByRole("button", { name: "Nachricht senden", exact: true })
    .click();
  // A lost acknowledgement must recover without a manual retry.
  await expect(
    page
      .locator(".message.mine .markdown")
      .filter({ hasText: "Nur einmal zustellen" }),
  ).toBeVisible();
  await expect(page.locator(".message.outgoing")).toHaveCount(0, {
    timeout: 20000,
  });
  const st = await (await request.get(`${fixture}/__test/state`)).json();
  expect(
    st.snapshot.latestMessages.filter(
      (m: any) => m.content === "Nur einmal zustellen",
    ),
  ).toHaveLength(1);
  expect(
    st.requests.filter(
      (r: any) =>
        r.path.endsWith("/messages") &&
        r.body.content === "Nur einmal zustellen",
    ),
  ).toHaveLength(1);
});
test("Offline versenden bleibt gespeichert und verbindet sich wieder", async ({
  page,
  context,
}) => {
  await login(page);
  await openMira(page);
  await context.setOffline(true);
  await page
    .getByLabel("Nachricht", { exact: true })
    .fill("Nach dem Netzwechsel senden");
  await page
    .getByRole("button", { name: "Nachricht senden", exact: true })
    .click();
  await expect(page.locator(".outgoing")).toContainText(
    "Nach dem Netzwechsel senden",
  );
  await context.setOffline(false);
  await expect(page.locator(".message.outgoing")).toHaveCount(0, {
    timeout: 20000,
  });
  await expect(page.locator(".message.mine")).toContainText(
    "Nach dem Netzwechsel senden",
  );
});
test("HTTP-503 bleibt über Neuladen gespeichert und wird automatisch zugestellt", async ({
  page,
  request,
}) => {
  await login(page);
  await openMira(page);
  await expect(page.locator(".chat-header .avatar")).not.toContainText(
    "helmet",
  );
  let failures = 0;
  await page.route("**/api/v0/**", async (route) => {
    failures++;
    await route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({
        error: { message: "Dienst vorübergehend nicht erreichbar" },
      }),
    });
  });
  await page
    .getByLabel("Nachricht", { exact: true })
    .fill("Automatisch nach Serverausfall");
  await page
    .getByRole("button", { name: "Nachricht senden", exact: true })
    .click();
  await expect(page.locator(".outgoing-error")).toContainText(
    "Dienst vorübergehend",
  );
  expect(failures).toBeGreaterThan(0);
  await page.reload();
  await expect(page.locator(".message.outgoing")).toContainText(
    "Automatisch nach Serverausfall",
  );
  await page.unroute("**/api/v0/**");
  await expect(page.locator(".message.outgoing")).toHaveCount(0, {
    timeout: 30000,
  });
  const state = await (await request.get(`${fixture}/__test/state`)).json();
  expect(
    state.snapshot.latestMessages.filter(
      (m: any) => m.content === "Automatisch nach Serverausfall",
    ),
  ).toHaveLength(1);
});

test("Agenten, Gruppen und Routinen lassen sich vollständig verwalten", async ({
  page,
  request,
}) => {
  await login(page);
  await page.getByRole("button", { name: "Team", exact: true }).click();
  await page.getByRole("button", { name: "Agent hinzufügen" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Alex");
  await page
    .getByLabel("Beschreibung", { exact: true })
    .fill("Allgemeiner Assistent");
  await page
    .getByRole("button", { name: "Agent anlegen", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Alex", exact: true }),
  ).toBeVisible();
  await page.getByRole("tab", { name: /^Gruppen/ }).click();
  await page.getByRole("button", { name: "Gruppe anlegen" }).click();
  await page.getByLabel("Gruppenname").fill("Projektteam");
  await page.getByLabel("Gemeinsames Ziel").fill("Gemeinsam recherchieren");
  await page
    .locator(".member-option")
    .filter({ hasText: "Mira" })
    .locator("input")
    .check();
  await page
    .locator(".member-option")
    .filter({ hasText: "Leo" })
    .locator("input")
    .check();
  await page.getByRole("button", { name: "Gruppe speichern" }).click();
  await expect(page.locator(".group-row")).toContainText("Projektteam");
  await page.getByRole("button", { name: "Aufgaben", exact: true }).click();
  await page.getByRole("button", { name: "Routine hinzufügen" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Morgenbriefing");
  await page
    .getByLabel("Aufgabe", { exact: true })
    .fill("Fasse die offenen Aufgaben zusammen.");
  await page.getByRole("button", { name: "Routine speichern" }).click();
  await expect(page.locator(".routine-card")).toContainText("Morgenbriefing");
  await page.getByRole("button", { name: "Pausieren", exact: true }).click();
  await expect(page.locator(".routine-card .badge")).toHaveText("Pausiert");
  const st = await (await request.get(`${fixture}/__test/state`)).json();
  expect(st.routines[0].enabled).toBe(false);
  expect(st.routines[0].schedule).toBe("0 9 * * *");
});
test("Rückfragen, Mehrfachauswahl und Geheimnisse nutzen die richtigen Endpunkte", async ({
  page,
  request,
}) => {
  await login(page);
  await openMira(page);
  await request.post(`${fixture}/__test/inject`, {
    data: {
      metadata: {
        type: "widget",
        widget: {
          prompt: "Welche Bereiche?",
          multiSelect: true,
          options: [
            { label: "Recherche", value: "research" },
            { label: "Code", value: "code" },
          ],
        },
      },
    },
  });
  await page.getByLabel("Recherche", { exact: true }).check();
  await page.getByLabel("Code", { exact: true }).check();
  await page
    .getByRole("button", { name: "Antwort senden", exact: true })
    .click();
  await expect(page.locator(".question-result")).toContainText("Recherche · Code");
  await request.post(`${fixture}/__test/inject`, {
    data: {
      metadata: {
        type: "secret-request",
        secretRequest: { label: "Test-Zugangsschlüssel", name: "TEST_KEY" },
      },
    },
  });
  await page.getByLabel("Test-Zugangsschlüssel").fill("not-a-real-secret");
  await page.getByRole("button", { name: "Sicher übermitteln" }).click();
  await expect(page.getByText("Zugangsdaten übermittelt.")).toBeVisible();
  await expect(page.getByText("not-a-real-secret")).toHaveCount(0);
});
test("Computer zeigt VNC und gibt die übernommene Steuerung wieder frei", async ({
  page,
  request,
}) => {
  await login(page);
  await openMira(page);
  await page
    .getByRole("button", { name: "Computer öffnen", exact: true })
    .click();
  await expect(page.getByText("Live-Ansicht", { exact: true })).toBeVisible();
  await expect(page.locator(".screen-canvas canvas")).toBeVisible();
  await page.getByRole("button", { name: "Übernehmen", exact: true }).click();
  await expect(page.getByText("Du steuerst den Computer")).toBeVisible();
  await page.getByRole("button", { name: "Schließen", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const st = await (await request.get(`${fixture}/__test/state`)).json();
  expect(st.control).toBeNull();
});
test("Kleine Displays, Tablet und Einstellungen bleiben bedienbar", async ({
  page,
}) => {
  await login(page);
  await page.screenshot({
    path: "test-results/inbox-phone.png",
    fullPage: true,
  });
  await openMira(page);
  await page.screenshot({
    path: "test-results/chat-phone.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 320, height: 740 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await page.getByRole("button", { name: "Zurück zu den Chats" }).click();
  await page
    .getByRole("button", { name: "Einstellungen", exact: true })
    .click();
  await page.getByRole("button", { name: /Modell & Anbieter/ }).click();
  await page
    .getByRole("button", { name: "Modell wechseln", exact: true })
    .click();
  await expect(page.getByLabel("Modell", { exact: true })).toHaveValue(
    "fixture-model",
  );
  await page.getByRole("button", { name: "Auswahl testen" }).click();
  await expect(page.getByRole("status")).toContainText(
    "Modellaufruf mit Werkzeugdefinition erfolgreich",
  );
  while (
    await page.getByRole("button", { name: "Schließen", exact: true }).count()
  )
    await page
      .getByRole("button", { name: "Schließen", exact: true })
      .last()
      .click();
  await page.getByRole("button", { name: /Design & Effekte/ }).click();
  await page.getByLabel("Farbschema").selectOption("light");
  await page.getByRole("button", { name: "Schließen", exact: true }).click();
  await page.screenshot({
    path: "test-results/settings-small-light.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole("button", { name: "Chats", exact: true }).click();
  await page.screenshot({
    path: "test-results/inbox-tablet.png",
    fullPage: true,
  });
});

test("MCP und eigene Skills werden auf dem Server angelegt", async ({
  page,
  request,
}) => {
  await login(page);
  await page
    .getByRole("button", { name: "Einstellungen", exact: true })
    .click();
  await page.getByRole("button", { name: /MCP & Konnektoren/ }).click();
  await page
    .getByRole("button", { name: "Eigenen MCP verbinden", exact: true })
    .click();
  await page.getByLabel("Name", { exact: true }).fill("Recherche MCP");
  await page.getByLabel("MCP-Adresse").fill("https://mcp.example.org/mcp");
  await page.getByRole("button", { name: "MCP hinzufügen" }).click();
  await expect(page.locator(".connection-card")).toContainText("Recherche MCP");
  await page.getByRole("button", { name: "Zurück", exact: true }).click();
  await page
    .getByRole("button", { name: "Eigene Skills", exact: true })
    .click();
  await page.getByRole("button", { name: "Skill erstellen" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Sorgfältige Recherche");
  await page
    .getByLabel("Kurzbeschreibung")
    .fill("Quellen nachvollziehbar nennen");
  await page
    .getByLabel("Arbeitsanweisung (Markdown)")
    .fill("Prüfe Zahlen anhand von Primärquellen.");
  await page.getByLabel("Mira", { exact: true }).check();
  await page.getByRole("button", { name: "Skill speichern" }).click();
  await expect(
    page
      .locator(".connection-card")
      .filter({ hasText: "Sorgfältige Recherche" }),
  ).toBeVisible();
  const st = await (await request.get(`${fixture}/__test/state`)).json();
  expect(
    st.requests.find((r: any) => r.path.endsWith("/custom-mcp")).body.url,
  ).toBe("https://mcp.example.org/mcp");
  expect(
    st.requests.find((r: any) => r.path.endsWith("/plugin-skills")).body
      .enabledBotIds,
  ).toEqual(["mira"]);
  await page.getByRole("button", { name: "Skill erstellen" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Sorgfältige Recherche");
  await page
    .getByLabel("Arbeitsanweisung (Markdown)")
    .fill("Darf das Original nicht überschreiben.");
  await page.getByRole("button", { name: "Skill speichern" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Ein Skill mit diesem Namen existiert bereits.",
  );
  const afterDuplicate = await (
    await request.get(`${fixture}/__test/state`)
  ).json();
  expect(
    afterDuplicate.requests.filter(
      (r: any) => r.method === "POST" && r.path.endsWith("/plugin-skills"),
    ),
  ).toHaveLength(1);
});
test("Sprachaufnahme wird direkt als Nachricht gesendet", async ({
  page,
  context,
  request,
}) => {
  await context.grantPermissions(["microphone"]);
  await login(page);
  await openMira(page);
  await page.getByRole("button", { name: "Sprachnachricht aufnehmen" }).click();
  await expect(page.locator(".voice-time")).toHaveText("0:01");
  await page.getByRole("button", { name: "Aufnahme senden" }).click();
  await expect(page.locator(".message.mine .markdown")).toHaveText(
    "Bitte fasse die neuesten Ergebnisse zusammen.",
  );
  await expect(page.getByLabel("Nachricht", { exact: true })).toHaveValue("");
  const st = await (await request.get(`${fixture}/__test/state`)).json();
  expect(
    st.requests.some(
      (r: any) => r.path === "/api/v0/transcriptions" && r.bytes > 0,
    ),
  ).toBeTruthy();
  expect(
    st.requests.filter(
      (r: any) => r.method === "POST" && r.path.endsWith("/messages"),
    ),
  ).toHaveLength(1);
});
test("Sprachdienstwechsel setzt passende Adresse und entfernt fremde Zugangsdaten", async ({
  page,
  request,
}) => {
  await login(page);
  await page
    .getByRole("button", { name: "Einstellungen", exact: true })
    .click();
  await page.getByRole("button", { name: /APIs & Verbindungen/ }).click();
  await page
    .getByRole("button", { name: "Verbindung hinzufügen", exact: true })
    .click();
  await page.getByRole("button", { name: /OpenAI · Sprache/ }).click();
  await expect(page.getByLabel("API-Adresse", { exact: true })).toHaveValue(
    "https://api.openai.com/v1",
  );
  await expect(page.getByLabel("Sprachmodell", { exact: true })).toHaveValue(
    "whisper-1",
  );
  await expect(
    page.getByRole("button", { name: "Speichern", exact: true }),
  ).toBeDisabled();
  await page
    .getByLabel("Spracherkennung aktivieren", { exact: true })
    .uncheck();
  await page.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect
    .poll(async () => {
      const state = await (await request.get(`${fixture}/__test/state`)).json();
      return state.requests.find(
        (r: any) => r.method === "PUT" && r.path.endsWith("/transcription"),
      )?.body;
    })
    .toMatchObject({ provider: "openai", apiKey: null, enabled: false });
});
test("Suche lädt den Nachrichtenkontext und Abmelden löscht lokale Kontodaten", async ({
  page,
  request,
}) => {
  await login(page);
  await page
    .getByLabel("Chats und Nachrichten durchsuchen")
    .fill("Recherche ist fertig");
  await page.locator(".search-result").click();
  await expect(
    page.getByRole("heading", { name: "Drei nächste Schritte" }),
  ).toBeVisible();
  await expect
    .poll(async () => {
      const st = await (await request.get(`${fixture}/__test/state`)).json();
      return st.requests.some((r: any) => r.path.endsWith("/context"));
    })
    .toBeTruthy();
  await page.getByRole("button", { name: "Zurück zu den Chats" }).click();
  await page
    .getByRole("button", { name: "Einstellungen", exact: true })
    .click();
  await page.getByRole("button", { name: /^Server/ }).click();
  await page.getByRole("button", { name: "Abmelden", exact: true }).click();
  await page.getByRole("button", { name: "Bestätigen", exact: true }).click();
  await expect(page.getByLabel("Serveradresse")).toBeVisible();
  expect(
    await page.evaluate(() =>
      Object.keys(sessionStorage).filter(
        (k) => k.startsWith("ot:cache-") || k === "ot:session",
      ),
    ),
  ).toEqual([]);
});
