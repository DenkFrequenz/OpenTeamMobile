import { test, expect } from "@playwright/test";
import { goToServerSetup } from "./setup";

for (const rejectSave of [false, true]) {
  test(`connect saves the entered account first${rejectSave ? " and stops on save failure" : ""}`, async ({ page, request }) => {
    await request.post("http://127.0.0.1:19889/__test/reset");
    const calls: string[] = [];
    let saved: any;
    await page.route("**/api/v0/plugins", route => route.fulfill({ json: {
      catalog: [], activity: [], botCount: 1,
      installs: [{ id: "mail-install", pluginKey: "email", name: "Test mailbox", description: "Test", status: "installed", connections: [{
        id: "mail-account", name: "Test mailbox", alias: "default", pluginKey: "email", connectorKey: "email", transport: "stdio", auth: "none", status: "disconnected", configured: false, tools: [],
      }] }],
    } }));
    await page.route("**/api/v0/plugin-connections/*/configuration", async route => {
      if (route.request().method() === "GET") {
        return route.fulfill({ json: {
          fields: [
            { key: "EMAIL_ADDRESS", label: "Mailbox address", type: "string", required: true, secret: false },
            { key: "EMAIL_PASSWORD", label: "Mailbox password", type: "string", required: true, secret: true },
          ], values: {}, configuredSecrets: [], manualCallbackSupported: false,
        } });
      }
      calls.push("save"); saved = route.request().postDataJSON();
      await route.fulfill(rejectSave
        ? { status: 400, json: { error: { code: "plugin_setup_invalid", message: "Setup rejected" } } }
        : { json: { configured: true } });
    });
    await page.route("**/api/v0/plugin-connections/*/connect", async route => {
      calls.push("connect");
      expect(saved.values.EMAIL_ADDRESS).toBe("test@example.com");
      expect(saved.secrets.EMAIL_PASSWORD).toEqual({ action: "replace", value: "test-only-password" });
      await route.fulfill({ json: { status: "ready" } });
    });
    await page.goto("/"); await goToServerSetup(page);
    await page.getByLabel("Serveradresse").fill("http://127.0.0.1:19889");
    await page.getByLabel("Benutzername", { exact: true }).fill("tester");
    await page.getByLabel("Passwort", { exact: true }).fill("test-password");
    await page.getByRole("button", { name: "Mit meinem Team verbinden" }).click();
    await page.getByRole("button", { name: "Einstellungen", exact: true }).click();
    await page.getByRole("button", { name: /MCP & Konnektoren/ }).click();
    await page.getByRole("button", { name: /Test mailbox/ }).click();
    await page.getByLabel("Mailbox address").fill("test@example.com");
    await page.getByLabel("Mailbox password").fill("test-only-password");
    await page.getByRole("button", { name: "Verbinden", exact: true }).click();
    await expect.poll(() => calls).toEqual(rejectSave ? ["save"] : ["save", "connect"]);
    if (rejectSave) await expect(page.getByText("Setup rejected")).toBeVisible();
  });
}
