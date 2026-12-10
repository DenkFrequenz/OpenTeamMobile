import { goToServerSetup } from "./setup";
import {
  test,
  expect,
  type Page,
  type APIRequestContext,
} from "@playwright/test";
const fixture = "http://127.0.0.1:19889";
const prompt =
  "Welche Freigabe möchtest du für die Kommunikation mit Interessenten vorsehen?";
const options = [
  { label: "Jede Nachricht vor dem Senden prüfen", value: "review" },
  {
    label:
      "Antworten und Verhandlungen selbstständig, Verkaufszusage nur nach Freigabe",
    value: "negotiate",
  },
  {
    label:
      "Auch Verkaufszusagen innerhalb des vereinbarten Rahmens selbstständig",
    value: "sell",
  },
];
async function enter(page: Page) {
  await page.goto("/");
  await goToServerSetup(page);
  await page.getByLabel("Serveradresse").fill(fixture);
  await page.getByLabel("Benutzername", { exact: true }).fill("tester");
  await page.getByLabel("Passwort", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Mit meinem Team verbinden" }).click();
  await page.getByRole("button", { name: "Chats", exact: true }).click();
  await page.locator(".chat-row").filter({ hasText: "Mira" }).click();
}
async function inject(
  request: APIRequestContext,
  widget: object,
  content = "",
) {
  await request.post(fixture + "/__test/inject", {
    data: { content, metadata: { type: "widget", widget } },
  });
}
test.beforeEach(async ({ request }) => {
  await request.post(fixture + "/__test/reset");
});

test("chat previews render emphasis and still open the conversation", async ({
  page,
  request,
}) => {
  const content =
    "Der **Verkaufsagent ist angelegt**. [Details](https://example.com) " +
    "Weiterer Text. ".repeat(40);
  await request.post(fixture + "/__test/inject", { data: { content } });
  await enter(page);
  await page.getByRole("button", { name: "Zurück zu den Chats" }).click();
  const row = page.locator(".chat-row").filter({ hasText: "Mira" });
  await expect(row.locator(".chat-preview strong")).toHaveText(
    "Verkaufsagent ist angelegt",
  );
  await expect(row.locator(".chat-preview")).not.toContainText("**");
  await expect(row.locator("a, img, button")).toHaveCount(0);
  const layout = await row
    .locator(".chat-preview")
    .evaluate((e) => ({
      height: e.clientHeight,
      line: parseFloat(getComputedStyle(e).lineHeight),
      width: e.clientWidth,
      scroll: e.scrollWidth,
    }));
  expect(layout.height).toBeLessThanOrEqual(layout.line + 1);
  expect(layout.scroll).toBeGreaterThan(layout.width);
  await row.click();
  await expect(page.locator(".message .markdown strong").last()).toHaveText(
    "Verkaufsagent ist angelegt",
  );
});

test("single choices send only the final selection after confirmation", async ({
  page,
  request,
}) => {
  await enter(page);
  await inject(
    request,
    { prompt, options, allowCustom: true },
    "**" + prompt + "**",
  );
  const card = page.locator(".question-card");
  await expect(card.getByRole("heading", { name: prompt })).toHaveCount(1);
  await expect(
    page.locator(".message.has-question > .bubble > .markdown"),
  ).toHaveCount(0);
  await expect(card.getByRole("textbox")).toHaveCount(0);
  await expect(
    card.getByRole("button", { name: "Antwort senden" }),
  ).toBeDisabled();
  await card.getByLabel(options[0].label, { exact: true }).check();
  await card.getByLabel(options[1].label, { exact: true }).check();
  const before = await (await request.get(fixture + "/__test/state")).json();
  expect(
    before.requests.filter((r: any) => r.path.endsWith("/widget-response")),
  ).toHaveLength(0);
  await card.getByRole("button", { name: "Antwort senden" }).click();
  await expect(card.locator(".question-result")).toContainText(
    options[1].label,
  );
  await expect(card.getByRole("heading", { name: prompt })).toHaveCount(1);
  const after = await (await request.get(fixture + "/__test/state")).json();
  expect(
    after.requests
      .filter((r: any) => r.path.endsWith("/widget-response"))
      .map((r: any) => r.body.value),
  ).toEqual(["negotiate"]);
});

test("custom answers replace a single choice and survive a failed submission", async ({
  page,
  request,
}) => {
  await enter(page);
  await inject(
    request,
    { prompt, options, allowCustom: true },
    "Ein eigener Hinweis, der erhalten bleiben muss.",
  );
  const card = page.locator(".question-card");
  await expect(page.locator(".message.has-question .markdown")).toHaveText(
    "Ein eigener Hinweis, der erhalten bleiben muss.",
  );
  await card.getByLabel(options[0].label, { exact: true }).check();
  await card.getByLabel("Eigene Antwort", { exact: true }).check();
  await expect(
    card.getByLabel(options[0].label, { exact: true }),
  ).not.toBeChecked();
  await card
    .getByLabel("Deine Antwort", { exact: true })
    .fill("Erst gemeinsam ausprobieren.");
  let attempts = 0;
  await page.route("**/widget-response", (route) =>
    ++attempts === 1
      ? route.fulfill({
          status: 503,
          body: '{"error":{"message":"Temporary failure"}}',
        })
      : route.continue(),
  );
  await card.getByRole("button", { name: "Antwort senden" }).click();
  await expect(card.getByRole("alert")).toBeVisible();
  await expect(card.getByLabel("Deine Antwort", { exact: true })).toHaveValue(
    "Erst gemeinsam ausprobieren.",
  );
  await card.getByRole("button", { name: "Antwort senden" }).click();
  await expect(card.locator(".question-result")).toContainText(
    "Erst gemeinsam ausprobieren.",
  );
  const after = await (await request.get(fixture + "/__test/state")).json();
  expect(
    after.requests
      .filter((r: any) => r.path.endsWith("/widget-response"))
      .map((r: any) => r.body.value),
  ).toEqual(["Erst gemeinsam ausprobieren."]);
});

test("multiple choices and custom text use one response, skipping sends none", async ({
  page,
  request,
}) => {
  await enter(page);
  const widget = {
    prompt: "Welche Bereiche?",
    multiSelect: true,
    allowCustom: true,
    options: [
      { label: "Recherche", value: "research" },
      { label: "Code", value: "code" },
    ],
  };
  await inject(request, widget);
  const card = page.locator(".question-card").last();
  await card.getByLabel("Recherche", { exact: true }).check();
  await card.getByLabel("Code", { exact: true }).check();
  await card.getByLabel("Eigene Antwort", { exact: true }).check();
  await card.getByLabel("Deine Antwort", { exact: true }).fill("Design");
  await card.getByRole("button", { name: "Antwort senden" }).click();
  await expect(card.locator(".question-result")).toContainText(
    "Recherche · Code · Design",
  );
  await inject(request, { ...widget, prompt: "Noch eine Frage?" });
  await page.getByRole("button", { name: "Überspringen" }).click();
  await expect(page.locator(".question-result").last()).toHaveText(
    "Übersprungen",
  );
  const after = await (await request.get(fixture + "/__test/state")).json();
  expect(
    after.requests
      .filter((r: any) => r.path.endsWith("/widget-response"))
      .map((r: any) => r.body.value),
  ).toEqual(["research\ncode\nDesign"]);
  expect(
    after.requests.filter((r: any) => r.path.endsWith("/widget-dismiss")),
  ).toHaveLength(1);
});

for (const design of ["aurora", "botanik"]) {
  test(`question layout keeps spacing and readable choices in ${design}`, async ({
    page,
    request,
  }) => {
    await enter(page);
    await page.evaluate((design) => {
      document.documentElement.dataset.design = design;
      document.documentElement.dataset.theme =
        design === "aurora" ? "dark" : "light";
    }, design);
    await inject(request, { prompt, options, allowCustom: true }, prompt);
    const card = page.locator(".question-card");
    await expect(card).toBeVisible();
    for (const [width, height, font] of [
      [414, 896, 16],
      [320, 740, 20],
      [896, 414, 16],
    ]) {
      await page.setViewportSize({ width, height });
      await page.evaluate((font) => {
        document.documentElement.style.fontSize = font + "px";
      }, font);
      const box = await card.evaluate((e) => ({
        width: e.clientWidth,
        scroll: e.scrollWidth,
      }));
      expect(box.scroll).toBeLessThanOrEqual(box.width + 1);
      const title = await card.locator(".question-prompt").boundingBox();
      const rows = await card
        .locator(".question-options .question-option")
        .evaluateAll((es) => es.map((e) => e.getBoundingClientRect().toJSON()));
      expect(rows[0].top - title!.y - title!.height).toBeGreaterThanOrEqual(19);
      for (let i = 1; i < rows.length; i++) {
        expect(Math.abs(rows[i].width - rows[0].width)).toBeLessThan(1);
        expect(rows[i].top - rows[i - 1].bottom).toBeGreaterThanOrEqual(9);
      }
      await page.screenshot({
        path: `verification/questions/${design}-${width}.png`,
      });
    }
  });
}

for (const design of ["aurora", "botanik"]) {
  test(`resolved questions show a compact answer in ${design}`, async ({ page, request }) => {
    await enter(page);
    await page.evaluate(design => { document.documentElement.dataset.design = design; document.documentElement.dataset.theme = design === "aurora" ? "dark" : "light"; }, design);
    await inject(request, { prompt, options, allowCustom: true });
    const card = page.locator(".question-card");
    await card.getByLabel(options[0].label, { exact: true }).check();
    const activeHeight = (await card.boundingBox())!.height;
    await card.getByRole("button", { name: "Antwort senden" }).click();
    await expect(card).toHaveClass(/question-resolved/);
    await expect(card.locator(".question-answer")).toHaveText(options[0].label);
    await expect(card.getByRole("button")).toHaveCount(0);
    expect((await card.boundingBox())!.height).toBeLessThan(activeHeight * .7);
    for (const [width, height, font] of [[414,896,16],[320,740,20],[896,414,16]]) {
      await page.setViewportSize({width,height});
      await page.evaluate(font => { document.documentElement.style.fontSize = font + "px"; },font);
      await card.scrollIntoViewIfNeeded();
      const layout = await card.evaluate(e => { const p=e.querySelector('.question-prompt')!.getBoundingClientRect(), a=e.querySelector('.question-answer')!.getBoundingClientRect();return {width:e.clientWidth,scroll:e.scrollWidth,px:p.x,ax:a.x}; });
      expect(layout.scroll).toBeLessThanOrEqual(layout.width+1);
      expect(Math.abs(layout.px-layout.ax)).toBeLessThan(1);
      await page.screenshot({path:`verification/questions/resolved-${design}-${width}.png`});
    }
  });
}
