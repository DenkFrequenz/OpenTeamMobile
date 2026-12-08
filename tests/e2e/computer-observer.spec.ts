import { goToServerSetup } from "./setup";
import { test, expect } from "@playwright/test";

const fixture = "http://127.0.0.1:19889";
test.use({ reducedMotion: "reduce" });

test("Zuschauen zeigt neue Bilder, sendet keine Eingaben und entzieht eine übernommene Steuerung wieder", async ({
  page,
  request,
}) => {
  await request.post(fixture + "/__test/reset");
  await page.goto("/");
  await goToServerSetup(page);
  await page.getByLabel("Serveradresse").fill(fixture);
  await page.getByLabel("Benutzername", { exact: true }).fill("tester");
  await page.getByLabel("Passwort", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Mit meinem Team verbinden" }).click();
  await page.getByRole("button", { name: "Team", exact: true }).click();
  await page.getByLabel("Computer von Mira", { exact: true }).click();
  const stage = page.locator(".screen-canvas");
  await expect(page.getByText("Live-Ansicht", { exact: true })).toBeVisible();
  await expect(stage).toHaveAttribute("inert", "");
  const canvas = stage.locator("canvas");
  await expect(canvas).toBeVisible();
  const pixel = () =>
    canvas.evaluate((e: HTMLCanvasElement) => [
      ...e.getContext("2d")!.getImageData(80, 80, 1, 1).data,
    ]);
  const before = await pixel();
  await request.post(fixture + "/__test/frame", { data: { color: 195 } });
  await expect.poll(pixel).not.toEqual(before);
  const box = (await canvas.boundingBox())!;
  const tap = async () => {
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.touchscreen.tap(box.x + box.width / 3, box.y + box.height / 3);
    await page.keyboard.press("a");
  };
  const inputCount = async () =>
    (await (await request.get(fixture + "/__test/state")).json()).vncInputs
      .length;
  await tap();
  expect(await inputCount()).toBe(0);
  await page.getByRole("button", { name: "Übernehmen", exact: true }).click();
  await expect(
    page.getByText("Du steuerst den Computer", { exact: true }),
  ).toBeVisible();
  await expect(stage).not.toHaveAttribute("inert");
  await tap();
  await expect.poll(inputCount).toBeGreaterThan(0);
  await page
    .getByRole("button", { name: "Steuerung zurückgeben", exact: true })
    .click();
  await expect(page.getByText("Live-Ansicht", { exact: true })).toBeVisible();
  await expect(stage).toHaveAttribute("inert", "");
  const released = await inputCount();
  await tap();
  expect(await inputCount()).toBe(released);
  const returnedFrame = await pixel();
  await request.post(fixture + "/__test/frame", { data: { color: 95 } });
  await expect.poll(pixel).not.toEqual(returnedFrame);
  await page.getByRole("button", { name: "Übernehmen", exact: true }).click();
  await expect(
    page.getByText("Du steuerst den Computer", { exact: true }),
  ).toBeVisible();
  const takeover = await request.post(
    fixture + "/api/v0/bots/mira/screen/takeover",
    {
      headers: { authorization: "Bearer fixture-token" },
      data: { active: true, controlId: "other-device" },
    },
  );
  expect(takeover.ok()).toBe(true);
  await expect(
    page.getByText("Ein anderes Gerät steuert", { exact: true }),
  ).toBeVisible({ timeout: 10000 });
  await expect(stage).toHaveAttribute("inert", "");
  const revoked = await inputCount();
  await tap();
  expect(await inputCount()).toBe(revoked);
  await page.getByLabel("Schließen", { exact: true }).click();
  expect(
    (await (await request.get(fixture + "/__test/state")).json()).control.id,
  ).toBe("other-device");
});
