import { goToServerSetup } from "./setup";
import { test, expect, type Page } from "@playwright/test";
test.use({ reducedMotion: "reduce" });
const fixture = "http://127.0.0.1:19889";
async function enter(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await goToServerSetup(page);
  await page.getByLabel("Serveradresse").fill(fixture);
  await page.getByLabel("Benutzername", { exact: true }).fill("tester");
  await page.getByLabel("Passwort", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Mit meinem Team verbinden" }).click();
  await expect(page.locator(".workspace-hero")).toBeVisible();
}
async function fits(page: Page) {
  const layout = await page.evaluate(() => {
    const shell = document.querySelector(".app-shell")!;
    return {
      viewport: innerWidth,
      document: document.documentElement.scrollWidth,
      shell: shell.clientWidth,
      content: shell.scrollWidth,
    };
  });
  expect(layout.document, "Page fits the viewport").toBeLessThanOrEqual(
    layout.viewport + 1,
  );
  expect(layout.content, "App content fits the shell").toBeLessThanOrEqual(
    layout.shell + 1,
  );
}
test.beforeEach(async ({ request }) => {
  await request.post(fixture + "/__test/reset");
});

test("Sechs Bildwelten, bewegte Figuren und gespeicherte Auswahl", async ({
  page,
  request,
}) => {
  await enter(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page
    .getByRole("button", { name: "Einstellungen", exact: true })
    .click();
  await page.getByRole("button", { name: /Design & Effekte/ }).click();
  await expect(page.locator(".design-card")).toHaveCount(6);
  for (const id of [
    "studio",
    "aurora",
    "orbit",
    "botanik",
    "blueprint",
    "pop",
  ]) {
    await page.locator(`.design-card:has([data-preview="${id}"])`).click();
    await expect(page.locator("html")).toHaveAttribute("data-design", id);
    await fits(page);
    expect(
      await page
        .locator(".preview-window > strong")
        .evaluateAll((nodes) =>
          nodes.every((node) => node.scrollWidth <= node.clientWidth + 1),
        ),
    ).toBe(true);
    await page.screenshot({
      animations: "disabled",
      path: `verification/design/gallery-${id}.png`,
    });
  }
  await page.getByRole("button", { name: "Schließen", exact: true }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-design", "pop");
  await page.getByRole("button", { name: "Team", exact: true }).click();
  await page.getByLabel("Agent hinzufügen").click();
  await expect(
    page.getByRole("radiogroup", { name: "Figur auswählen" }),
  ).toBeVisible();
  await expect(page.getByRole("radio")).toHaveCount(12);
  await expect(page.locator(".figure-grid svg")).toHaveCount(12);
  expect(
    await page
      .locator(".identity-preview .robot-figure")
      .evaluate(
        (node) =>
          node.getBoundingClientRect().width >=
          node.parentElement!.getBoundingClientRect().width * 0.8,
      ),
  ).toBe(true);
  await page.getByRole("radio", { name: "Figur Pod", exact: true }).click();
  expect(
    await page
      .locator(".identity-preview .figure-body")
      .evaluate((e) => getComputedStyle(e).animationName),
  ).not.toBe("none");
  await page
    .getByRole("radio", { name: "Figur Pod", exact: true })
    .press("ArrowRight");
  await expect(
    page.getByRole("radio", { name: "Figur Scout", exact: true }),
  ).toHaveAttribute("aria-checked", "true");
  await page.getByLabel("Name", { exact: true }).fill("Visueller Test");
  await page.locator(".figure-picker").scrollIntoViewIfNeeded();
  await page.screenshot({
    animations: "disabled",
    path: "verification/design/figures.png",
  });
  await page
    .getByRole("button", { name: "Agent anlegen", exact: true })
    .click();
  const state = await (await request.get(fixture + "/__test/state")).json();
  expect(
    state.snapshot.bots.find((b: any) => b.name === "Visueller Test"),
  ).toMatchObject({ icon: "periscope", title: "", description: "" });
  await page
    .getByRole("button", { name: "Einstellungen", exact: true })
    .click();
  await page.getByRole("button", { name: /Design & Effekte/ }).click();
  await page.getByRole("checkbox").uncheck();
  await expect(page.locator("html")).toHaveAttribute("data-effects", "off");
  await page.getByRole("button", { name: "Schließen", exact: true }).click();
  await page.getByRole("button", { name: "Team", exact: true }).click();
  expect(
    await page
      .locator(".figure-eyes")
      .first()
      .evaluate((e) => getComputedStyle(e).animationName),
  ).toBe("none");
});

test("Übersicht erklärt Funktionen und bereitet echte Aufträge ohne unbeabsichtigtes Senden vor", async ({
  page,
  request,
}) => {
  await enter(page);
  await expect(page.locator(".overview-metrics")).toContainText("3");
  expect(
    await page
      .locator(".workspace-scroll")
      .evaluate((e) => e.scrollHeight <= e.clientHeight + 1),
  ).toBe(true);
  await page.screenshot({
    animations: "disabled",
    path: "verification/design/home-mobile.png",
  });
  await page
    .getByRole("button", { name: /Was kann mein Team eigentlich/ })
    .click();
  await expect(
    page.getByRole("heading", { name: "Dein erster Auftrag" }),
  ).toBeVisible();
  await page
    .getByText("Wo deine Daten verarbeitet werden", { exact: true })
    .click();
  await expect(page.locator("details[open]")).toContainText("Modellanbieter");
  await page.screenshot({
    animations: "disabled",
    path: "verification/design/guide-mobile.png",
  });
  await page.getByRole("button", { name: "Als Vorlage verwenden" }).click();
  await expect(page.getByLabel("Deine Aufgabe")).toHaveValue(/Vergleiche drei/);
  await page
    .getByLabel("Deine Aufgabe")
    .fill("Recherchiere drei Angebote und nenne Quellen.");
  await page.getByRole("button", { name: "Im Chat vorbereiten" }).click();
  await expect(page.getByLabel("Nachricht", { exact: true })).toHaveValue(
    "Recherchiere drei Angebote und nenne Quellen.",
  );
  const state = await (await request.get(fixture + "/__test/state")).json();
  expect(
    state.requests.filter(
      (r: any) => r.method === "POST" && r.path.endsWith("/messages"),
    ),
  ).toHaveLength(0);
  await page.getByLabel("Nachricht senden", { exact: true }).click();
  await expect(page.locator(".message.mine")).toContainText(
    "Recherchiere drei Angebote",
  );
  await fits(page);
});

test("Lange Profile bleiben vollständig lesbar, Figuren werden übernommen und Suche funktioniert", async ({
  page,
}) => {
  await enter(page);
  await page.getByRole("button", { name: "Team", exact: true }).click();
  await page.getByLabel("Agent hinzufügen").click();
  await expect(page.getByRole("radio")).toHaveCount(12);
  await page.getByRole("radio", { name: "Figur Pilot", exact: true }).click();
  await expect(
    page.getByRole("radio", { name: "Figur Pilot", exact: true }),
  ).toHaveAttribute("aria-checked", "true");
  const name =
    "Persönlicher Assistent für Recherche, Projekte und tägliche Aufgaben";
  const description =
    "Arbeite sorgfältig und selbstständig. Prüfe Zahlen mit Rechenwerkzeugen. " +
    "Diesen vollständigen Text muss ich ohne abgeschnittene Zeilen lesen können. ".repeat(
      12,
    ) +
    "ENDE DER BESCHREIBUNG";
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Beschreibung", { exact: true }).fill(description);
  await page
    .getByRole("button", { name: "Agent anlegen", exact: true })
    .click();
  await page.getByLabel("Team durchsuchen").fill("Persönlicher");
  await expect(page.locator(".agent-card")).toHaveCount(1);
  await expect(page.locator(".agent-card h2")).toHaveText(name);
  await page.screenshot({
    animations: "disabled",
    path: "verification/design/long-agent-mobile.png",
  });
  await page.getByLabel("Profil von " + name).click();
  await expect(page.locator(".profile-description")).toHaveText(
    "ROLLE & ARBEITSWEISE" + description,
  );
  await page.locator(".profile-description").scrollIntoViewIfNeeded();
  expect(
    await page
      .locator(".profile-description .markdown")
      .evaluate((e) => e.scrollHeight <= e.clientHeight + 1),
  ).toBe(true);
  await fits(page);
  await page.screenshot({
    animations: "disabled",
    path: "verification/design/profile-mobile.png",
  });
});

test("Alle Hauptansichten passen auf kleine Displays und bleiben mit großer Schrift bedienbar", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await enter(page);
  await page
    .getByRole("button", { name: "Einstellungen", exact: true })
    .click();
  await page.getByRole("button", { name: /Design & Effekte/ }).click();
  await page.getByLabel("Textgröße").selectOption("large");
  await page.getByRole("button", { name: "Schließen", exact: true }).click();
  for (const name of [
    "Übersicht",
    "Chats",
    "Team",
    "Aufgaben",
    "Einstellungen",
  ]) {
    await page.getByRole("button", { name, exact: true }).click();
    await fits(page);
    const clippedLabels = await page
      .locator(".bottom-nav .nav-label")
      .evaluateAll((labels) =>
        labels
          .filter((label) => label.scrollWidth > label.clientWidth + 1)
          .map((label) => label.textContent),
      );
    expect(clippedLabels, "Navigation labels remain fully readable").toEqual(
      [],
    );
    const overflow = await page
      .locator(".app-main")
      .evaluate((root) =>
        [...root.querySelectorAll("h1,h2,h3,p,.button,.agent-name")]
          .filter(
            (e) =>
              e.getClientRects().length &&
              e.getBoundingClientRect().right > innerWidth + 1,
          )
          .map((e) => e.textContent?.slice(0, 40)),
      );
    expect(overflow).toEqual([]);
    await page.screenshot({
      animations: "disabled",
      path: "verification/design/small-large-" + name + ".png",
    });
  }
  await page.getByRole("button", { name: /Design & Effekte/ }).click();
  await page.getByLabel("Farbschema").selectOption("light");
  await page.getByRole("button", { name: "Schließen", exact: true }).click();
  await page.getByRole("button", { name: "Team", exact: true }).click();
  await fits(page);
  await page.screenshot({
    animations: "disabled",
    path: "verification/design/team-light-small.png",
  });
});

test("Chats, Aufgaben und Einstellungen sowie Tabletansicht werden sichtbar gerendert", async ({
  page,
}) => {
  await enter(page);
  await page.getByRole("button", { name: "Team", exact: true }).click();
  await page.screenshot({
    animations: "disabled",
    path: "verification/design/team-mobile.png",
  });
  await page.getByRole("button", { name: "Aufgaben", exact: true }).click();
  await page.getByLabel("Routine hinzufügen").click();
  await page
    .getByLabel("Name", { exact: true })
    .fill("Tägliches Recherche-Briefing");
  await page
    .getByLabel("Aufgabe", { exact: true })
    .fill(
      "Fasse wichtige Entwicklungen mit Quellen zusammen und notiere offene Fragen.",
    );
  await page.getByRole("button", { name: "Routine speichern" }).click();
  await expect(page.locator(".routine-card")).toBeVisible();
  await page.screenshot({
    animations: "disabled",
    path: "verification/design/tasks-mobile.png",
  });
  await page
    .getByRole("button", { name: "Einstellungen", exact: true })
    .click();
  await page.screenshot({
    animations: "disabled",
    path: "verification/design/settings-mobile.png",
  });
  await page.getByRole("button", { name: "Chats", exact: true }).click();
  await page.screenshot({
    animations: "disabled",
    path: "verification/design/inbox-mobile.png",
  });
  await page.locator(".chat-row").filter({ hasText: "Mira" }).click();
  await expect(page.locator(".chat-shortcuts")).toContainText("Computer");
  await page.screenshot({
    animations: "disabled",
    path: "verification/design/chat-mobile.png",
  });
  await page.setViewportSize({ width: 414, height: 460 });
  await page
    .getByLabel("Nachricht", { exact: true })
    .fill("Eine Nachricht mit sichtbarer Eingabe");
  await expect(
    page.getByLabel("Nachricht senden", { exact: true }),
  ).toBeInViewport();
  await fits(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole("button", { name: "Übersicht", exact: true }).click();
  await fits(page);
  await page.screenshot({
    animations: "disabled",
    path: "verification/design/home-tablet.png",
  });
});
