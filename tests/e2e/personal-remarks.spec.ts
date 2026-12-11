import { test, expect, type Page } from "@playwright/test";

const fixture = "http://127.0.0.1:19889";
const privateNote = "Privat nur für mich 7C91";
test.use({ reducedMotion: "reduce" });
test.beforeEach(async ({ request }) => {
  await request.post(fixture + "/__test/reset");
});

async function enter(page: Page) {
  await page.goto("/");
  await expect(
    page.locator(".setup, .login, .bottom-nav").first(),
  ).toBeVisible();
  if (await page.locator(".setup").count()) {
    await expect(page.locator(".setup")).not.toHaveAttribute(
      "data-step",
      "loading",
    );
    for (const [step, name] of [
      ["0", "Einrichtung starten"],
      ["1", "Weiter"],
      ["2", "Verstanden und weiter"],
      ["3", "Mein Server ist bereit"],
    ]) {
      if ((await page.locator(".setup").getAttribute("data-step")) === step)
        await page.getByRole("button", { name, exact: true }).click();
    }
  }
  if (await page.getByLabel("Serveradresse").isVisible()) {
    await page.getByLabel("Serveradresse").fill(fixture);
    await page.getByLabel("Benutzername", { exact: true }).fill("tester");
    await page.getByLabel("Passwort", { exact: true }).fill("test-password");
    await page
      .getByRole("button", { name: "Mit meinem Team verbinden" })
      .click();
  }
  await expect(page.locator(".bottom-nav")).toBeAttached();
  if (await page.getByLabel("Zurück zu den Chats").isVisible())
    await page.getByLabel("Zurück zu den Chats").click();
  await page.getByRole("button", { name: "Chats", exact: true }).click();
}
const row = (page: Page) =>
  page.locator("button.chat-row").filter({ hasText: "Mira" });
async function edit(page: Page, value: string) {
  await row(page).press("Shift+F10");
  await page
    .getByRole("button", { name: "Persönliche Bemerkung", exact: true })
    .click();
  await page.getByLabel("Bemerkung zu Mira", { exact: true }).fill(value);
  await page.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

test("notes survive reload, appear in chat and team, and never enter agent requests", async ({
  page,
  request,
}) => {
  const outgoing: string[] = [];
  page.on("request", (req) => {
    if (req.url().startsWith(fixture))
      outgoing.push(req.url() + (req.postData() ?? ""));
  });
  await enter(page);
  // Exercise the actual touch hold path as well as keyboard access below.
  await row(page).dispatchEvent("pointerdown", {
    pointerId: 1,
    pointerType: "touch",
    isPrimary: true,
    button: 0,
    clientX: 120,
    clientY: 210,
  });
  await expect(page.getByRole("dialog")).toBeVisible();
  await row(page).dispatchEvent("pointerup", {
    pointerId: 1,
    pointerType: "touch",
    isPrimary: true,
  });
  await page
    .getByRole("button", { name: "Persönliche Bemerkung", exact: true })
    .click();
  await page.getByLabel("Bemerkung zu Mira", { exact: true }).fill(privateNote);
  await page.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(row(page).locator(".row-between > strong")).toHaveText(
    `Mira (${privateNote})`,
  );
  await page.reload();
  await page.getByRole("button", { name: "Chats", exact: true }).click();
  await expect(row(page).locator(".row-between > strong")).toHaveText(
    `Mira (${privateNote})`,
  );
  await row(page).click();
  await expect(page.locator(".chat-title strong")).toHaveText(
    `Mira (${privateNote})`,
  );
  await page
    .getByLabel("Nachricht", { exact: true })
    .fill("Eine normale Nachricht");
  await page.getByLabel("Nachricht senden", { exact: true }).click();
  await expect(page.locator(".message.mine")).toContainText(
    "Eine normale Nachricht",
  );
  await page.getByLabel("Chat-Menü").click();
  await page
    .getByRole("button", { name: "Persönliche Bemerkung", exact: true })
    .click();
  await expect(
    page.getByLabel("Bemerkung zu Mira", { exact: true }),
  ).toHaveValue(privateNote);
  await page.getByRole("button", { name: "Schließen", exact: true }).click();
  await page.getByLabel("Zurück zu den Chats").click();
  await page.getByRole("button", { name: "Team", exact: true }).click();
  await expect(
    page.locator(".agent-card").filter({ hasText: "Mira" }).locator("h2"),
  ).toContainText(privateNote);
  const state = await (await request.get(fixture + "/__test/state")).json();
  expect(
    state.snapshot.bots.find((b: { name: string }) => b.name === "Mira"),
  ).toBeTruthy();
  expect(JSON.stringify(state)).not.toContain(privateNote);
  expect(outgoing.join("\n")).not.toContain(privateNote);
});

test("notes can be edited offline and removed durably", async ({
  page,
  context,
}) => {
  await enter(page);
  await context.setOffline(true);
  await edit(page, privateNote);
  await edit(page, "  E-Mails   für mich  ");
  await expect(row(page).locator(".row-between > strong")).toHaveText(
    "Mira (E-Mails für mich)",
  );
  await context.setOffline(false);
  await page.reload();
  await page.getByRole("button", { name: "Chats", exact: true }).click();
  await expect(row(page).locator(".row-between > strong")).toHaveText(
    "Mira (E-Mails für mich)",
  );
  await row(page).press("Shift+F10");
  await page
    .getByRole("button", { name: "Persönliche Bemerkung", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Bemerkung entfernen", exact: true })
    .click();
  await page.reload();
  await page.getByRole("button", { name: "Chats", exact: true }).click();
  await expect(row(page).locator(".row-between > strong")).toHaveText("Mira");
});

test("failed local storage keeps the editor open without pretending the note was saved", async ({
  page,
}) => {
  await enter(page);
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.endsWith("-personal-view"))
        throw new Error("Test: storage unavailable");
      return write.call(this, key, value);
    };
  });
  await row(page).press("Shift+F10");
  await page
    .getByRole("button", { name: "Persönliche Bemerkung", exact: true })
    .click();
  await page.getByLabel("Bemerkung zu Mira", { exact: true }).fill(privateNote);
  await page.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "Test: storage unavailable",
  );
  await expect(row(page).locator(".row-between > strong")).toHaveText("Mira");
});

test("notes are isolated by account even when two accounts use the same chat identifiers", async ({
  page,
}) => {
  await enter(page);
  await edit(page, privateNote);
  // The fixture uses identical chat ids. Change only the authenticated account id.
  await page.evaluate(() => {
    const session = JSON.parse(sessionStorage.getItem("ot:session")!);
    session.user.id = "another-owner";
    sessionStorage.setItem("ot:session", JSON.stringify(session));
  });
  await page.reload();
  await page.getByRole("button", { name: "Chats", exact: true }).click();
  await page.getByRole("button", { name: "Chats", exact: true }).click();
  await expect(row(page).locator(".row-between > strong")).toHaveText("Mira");
  await edit(page, "Anderes Konto");
  await page.evaluate(() => {
    const session = JSON.parse(sessionStorage.getItem("ot:session")!);
    session.user.id = "fixture-owner";
    sessionStorage.setItem("ot:session", JSON.stringify(session));
  });
  await page.reload();
  await page.getByRole("button", { name: "Chats", exact: true }).click();
  await expect(row(page).locator(".row-between > strong")).toHaveText(
    `Mira (${privateNote})`,
  );
});

for (const theme of ["dark", "light"] as const) {
  test(`long notes fit all designs in ${theme} with large text and a narrow screen`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await enter(page);
    await edit(
      page,
      "E-Mails und laufende Projekte mit Lieferanten und Kunden",
    );
    for (const design of [
      "aurora",
      "studio",
      "orbit",
      "botanik",
      "blueprint",
      "pop",
    ]) {
      await page.evaluate(
        ({ design, theme }) => {
          Object.assign(document.documentElement.dataset, {
            design,
            theme,
            text: "large",
          });
        },
        { design, theme },
      );
      await expect(row(page).locator(".personal-remark")).toBeVisible();
      const bounds = await row(page).evaluate((el) => {
        const title = el.querySelector("strong")!.getBoundingClientRect();
        const time = el.querySelector("time")!.getBoundingClientRect();
        return {
          title: title.right,
          time: time.left,
          document: document.documentElement.scrollWidth,
          viewport: innerWidth,
        };
      });
      expect(bounds.title).toBeLessThanOrEqual(bounds.time + 1);
      expect(bounds.document).toBeLessThanOrEqual(bounds.viewport + 1);
      await page.screenshot({
        path: `verification/remarks/${theme}-${design}.png`,
        animations: "disabled",
      });
    }
    await row(page).click();
    await page.getByLabel("Chat-Menü").click();
    await page
      .getByRole("button", { name: "Persönliche Bemerkung", exact: true })
      .click();
    await page.setViewportSize({ width: 800, height: 360 });
    await page
      .getByRole("button", { name: "Speichern", exact: true })
      .scrollIntoViewIfNeeded();
    await expect(
      page.getByRole("button", { name: "Speichern", exact: true }),
    ).toBeInViewport();
    await page.screenshot({
      path: `verification/remarks/${theme}-editor-landscape.png`,
      animations: "disabled",
    });
  });
}
