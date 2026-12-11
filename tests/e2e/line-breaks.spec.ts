import { test, expect } from "@playwright/test";
import { goToServerSetup } from "./setup";

test("multiline messages keep their lines after sending and reopening", async ({ page, request }) => {
  await request.post("http://127.0.0.1:19889/__test/reset");
  await page.goto("/");
  await goToServerSetup(page);
  await page.getByLabel("Serveradresse").fill("http://127.0.0.1:19889");
  await page.getByLabel("Benutzername", { exact: true }).fill("tester");
  await page.getByLabel("Passwort", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Mit meinem Team verbinden" }).click();
  await page.getByRole("button", { name: "Chats", exact: true }).click();
  await page.locator(".chat-row").filter({ hasText: "Mira" }).click();
  const text = "Erste Zeile\nZweite Zeile\nDritte Zeile\n\nNeuer Absatz";
  await page.getByLabel("Nachricht", { exact: true }).fill(text);
  await page.getByRole("button", { name: "Nachricht senden", exact: true }).click();
  const message = page.locator(".message.mine .markdown").filter({ hasText: "Erste Zeile" });
  await expect(message).toBeVisible();
  await expect(message.locator("br")).toHaveCount(2);
  await expect(message.locator("p")).toHaveCount(2);
  expect(await message.innerText()).toBe("Erste Zeile\nZweite Zeile\nDritte Zeile\n\nNeuer Absatz");
  await page.reload();
  await expect(message).toBeVisible();
  await expect(message.locator("br")).toHaveCount(2);
  expect(await message.innerText()).toBe("Erste Zeile\nZweite Zeile\nDritte Zeile\n\nNeuer Absatz");
});
