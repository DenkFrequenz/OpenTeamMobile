import { goToServerSetup } from "./setup";
import { test, expect, type Page } from "@playwright/test";
const fixture = "http://127.0.0.1:19889";
async function enter(page: Page) {
  await page.context().grantPermissions(["microphone"]);
  await page.goto("/");
  await goToServerSetup(page);
  await page.getByLabel("Serveradresse").fill(fixture);
  await page.getByLabel("Benutzername", { exact: true }).fill("tester");
  await page.getByLabel("Passwort", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Mit meinem Team verbinden" }).click();
  await page.getByRole("button", { name: "Chats", exact: true }).click();
  await page.locator(".chat-row").filter({ hasText: "Mira" }).click();
  await expect(page.getByLabel("Nachricht", { exact: true })).toBeVisible();
}
async function record(page: Page) {
  await page.getByRole("button", { name: "Sprachnachricht aufnehmen" }).click();
  await expect(page.locator(".voice-time")).toHaveText("0:01");
}
test.beforeEach(async ({ request }) => {
  await request.post(fixture + "/__test/reset");
});

test("pause and resume retain audio, direct send happens once", async ({
  page,
  request,
}) => {
  await enter(page);
  const normal = await page.locator(".composer").boundingBox();
  await record(page);
  const recording = await page.locator(".composer").boundingBox();
  expect(Math.abs(recording!.height - normal!.height)).toBeLessThan(3);
  await page.getByRole("button", { name: "Aufnahme pausieren" }).click();
  await expect(page.locator(".voice-composer")).toHaveAttribute(
    "data-phase",
    "paused",
  );
  const pausedTime = await page.locator(".voice-time").innerText();
  await page.waitForTimeout(1200);
  await expect(page.locator(".voice-time")).toHaveText(pausedTime);
  await page.getByRole("button", { name: "Aufnahme fortsetzen" }).click();
  await expect(page.locator(".voice-time")).not.toHaveText(pausedTime);
  await page
    .getByRole("button", { name: "Aufnahme senden", exact: true })
    .click();
  await expect(page.locator(".message.mine .markdown")).toHaveText(
    "Bitte fasse die neuesten Ergebnisse zusammen.",
  );
  await expect(page.getByLabel("Nachricht", { exact: true })).toHaveValue("");
  const state = await (await request.get(fixture + "/__test/state")).json();
  expect(
    state.requests.filter(
      (r: any) => r.method === "POST" && r.path.endsWith("/messages"),
    ),
  ).toHaveLength(1);
});

test("discarding paused audio sends nothing and releases microphone", async ({
  page,
  request,
}) => {
  await enter(page);
  await record(page);
  await page.getByRole("button", { name: "Aufnahme pausieren" }).click();
  await page.getByRole("button", { name: "Aufnahme verwerfen" }).click();
  await expect(page.getByLabel("Nachricht", { exact: true })).toBeVisible();
  await record(page);
  await page.getByRole("button", { name: "Aufnahme verwerfen" }).click();
  const state = await (await request.get(fixture + "/__test/state")).json();
  expect(
    state.requests.filter(
      (r: any) =>
        r.path === "/api/v0/transcriptions" ||
        (r.method === "POST" && r.path.endsWith("/messages")),
    ),
  ).toHaveLength(0);
});

test("transcription failure retains the recording for retry without duplicate sending", async ({
  page,
}) => {
  await enter(page);
  let attempts = 0;
  await page.route("**/api/v0/transcriptions", async (route) => {
    attempts++;
    if (attempts === 1)
      await route.fulfill({
        status: 503,
        body: '{"error":"Speech service unavailable"}',
      });
    else await route.continue();
  });
  await record(page);
  await page
    .getByRole("button", { name: "Aufnahme senden", exact: true })
    .click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.locator(".message.mine")).toHaveCount(0);
  await page.getByRole("button", { name: "Aufnahme erneut senden" }).click();
  await expect(page.locator(".message.mine .markdown")).toHaveText(
    "Bitte fasse die neuesten Ergebnisse zusammen.",
  );
  expect(attempts).toBe(2);
});

test("a delayed transcription cannot send after leaving its chat", async ({
  page,
  request,
}) => {
  await enter(page);
  let finish: (() => void) | undefined;
  await page.route("**/api/v0/transcriptions", async (route) => {
    await new Promise<void>((resolve) => {
      finish = resolve;
    });
    await route.fulfill({
      contentType: "application/json",
      body: '{"text":"late recording"}',
    });
  });
  await record(page);
  await page
    .getByRole("button", { name: "Aufnahme senden", exact: true })
    .click();
  await expect.poll(() => !!finish).toBe(true);
  await page.getByRole("button", { name: "Zurück zu den Chats" }).click();
  finish!();
  await page.waitForTimeout(300);
  const state = await (await request.get(fixture + "/__test/state")).json();
  expect(
    state.requests.filter(
      (r: any) => r.method === "POST" && r.path.endsWith("/messages"),
    ),
  ).toHaveLength(0);
});

test("the recording limit pauses instead of sending without a tap", async ({
  page,
  request,
}) => {
  await page.clock.install();
  await enter(page);
  await page.getByRole("button", { name: "Sprachnachricht aufnehmen" }).click();
  await expect(page.locator(".voice-composer")).toHaveAttribute(
    "data-phase",
    "recording",
  );
  await page.clock.fastForward(301000);
  await expect(page.locator(".voice-composer")).toHaveAttribute(
    "data-phase",
    "paused",
  );
  await expect(page.locator(".voice-time")).toHaveText("5:00");
  await expect(
    page.getByRole("button", { name: "Aufnahme fortsetzen" }),
  ).toBeDisabled();
  const state = await (await request.get(fixture + "/__test/state")).json();
  expect(
    state.requests.filter((r: any) => r.path === "/api/v0/transcriptions"),
  ).toHaveLength(0);
});

for (const design of ["aurora", "botanik"]) {
  test(`compact recording fits ${design} at narrow, large text and landscape sizes`, async ({
    page,
  }) => {
    await enter(page);
    await page.evaluate((design) => {
      document.documentElement.dataset.design = design;
      document.documentElement.dataset.theme =
        design === "aurora" ? "dark" : "light";
    }, design);
    await record(page);
    for (const [width, height, font] of [
      [414, 896, 16],
      [320, 740, 20],
      [896, 414, 16],
    ]) {
      await page.setViewportSize({ width, height });
      await page.evaluate((font) => {
        document.documentElement.style.fontSize = font + "px";
      }, font);
      const bounds = await page
        .locator(".voice-composer")
        .evaluate((e) => ({ width: e.clientWidth, scroll: e.scrollWidth }));
      expect(bounds.scroll).toBeLessThanOrEqual(bounds.width + 1);
      const send = await page
        .locator(".voice-composer .send-button")
        .evaluate((e) => {
          const box = e.getBoundingClientRect(),
            icon = e.querySelector("svg")!.getBoundingClientRect();
          const parent = e.parentElement!.getBoundingClientRect();
          return {
            width: box.width,
            height: box.height,
            radius: getComputedStyle(e).borderRadius,
            dx: (icon.left + icon.right - box.left - box.right) / 2,
            dy: (icon.top + icon.bottom - box.top - box.bottom) / 2,
            top: box.top - parent.top,
            bottom: parent.bottom - box.bottom,
            right: parent.right - box.right,
          };
        });
      expect(send.width).toBe(send.height);
      expect(send.radius).toBe("50%");
      expect(Math.abs(send.dx) + Math.abs(send.dy)).toBeLessThan(1);
      expect(Math.abs(send.top - send.bottom)).toBeLessThan(1);
      expect(Math.abs(send.right - send.bottom)).toBeLessThan(1);
      const buttons = await page
        .locator(".voice-composer button")
        .evaluateAll((elements) =>
          elements.map((e) => e.getBoundingClientRect().toJSON()),
        );
      for (let i = 1; i < buttons.length; i++)
        expect(buttons[i].left - buttons[i - 1].right).toBeGreaterThanOrEqual(
          5,
        );
      await page.screenshot({
        path: `verification/voice/${design}-${width}.png`,
      });
    }
  });
}
