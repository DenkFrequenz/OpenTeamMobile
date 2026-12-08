import { expect, type Page } from "@playwright/test";

/** Follow first-run setup through its real controls; completed installs keep their login step. */
export async function goToServerSetup(page: Page) {
  await expect(page.locator(".setup, .bottom-nav").first()).toBeVisible();
  if (await page.locator(".bottom-nav").isVisible()) return;
  await expect(page.locator(".setup")).not.toHaveAttribute(
    "data-step",
    "loading",
  );
  if ((await page.locator(".setup").getAttribute("data-step")) === "0")
    await page
      .getByRole("button", { name: "Einrichtung starten", exact: true })
      .click();
  if ((await page.locator(".setup").getAttribute("data-step")) === "1")
    await page.getByRole("button", { name: "Weiter", exact: true }).click();
  if ((await page.locator(".setup").getAttribute("data-step")) === "2")
    await page
      .getByRole("button", { name: "Verstanden und weiter", exact: true })
      .click();
  if ((await page.locator(".setup").getAttribute("data-step")) === "3")
    await page
      .getByRole("button", { name: "Mein Server ist bereit", exact: true })
      .click();
  await expect(page.getByLabel("Serveradresse")).toBeVisible();
}
