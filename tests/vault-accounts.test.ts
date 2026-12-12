import { describe, expect, it } from "vitest";
import type { PluginConnectionView, PluginSettingsView } from "@openteam/contracts";
import { accountMatches, vaultAccounts } from "../src/vault-accounts";

const connection = (id: string, patch: Partial<PluginConnectionView> = {}) => ({
  id, pluginKey: "email", connectorKey: "email", name: "Mailbox", alias: "work",
  auth: "none", configured: true, status: "ready", accountDetails: { method: "IMAP", verifiedIdentity: "mail@example.com" }, ...patch,
}) as PluginConnectionView;
const settings = (connections: PluginConnectionView[], pluginKey = "email") => ({
  installs: [{ pluginKey, name: "Email", configuredEnvironment: [], connections }],
}) as unknown as PluginSettingsView;

describe("saved accounts in the shared vault", () => {
  it("includes saved email and OAuth accounts without requiring a second login entry", () => {
    expect(vaultAccounts(settings([connection("mail"), connection("oauth", { auth: "oauth", status: "disconnected", accountDetails: undefined })]))).toHaveLength(2);
  });
  it("keeps disconnected and revoked identities visible without claiming they are connected", () => {
    for (const status of ["disconnected", "revoked", "error"] as const) {
      const account = vaultAccounts(settings([connection("mail", { status })]))[0];
      expect(account.connection.status).toBe(status);
    }
  });
  it("omits unconfigured installations and local tools that have no account", () => {
    expect(vaultAccounts(settings([connection("empty", { configured: false, status: "disconnected", accountDetails: undefined })]))).toEqual([]);
    expect(vaultAccounts(settings([connection("files", { pluginKey: "filesystem", accountDetails: undefined })], "filesystem"))).toEqual([]);
  });
  it("uses stable connection IDs and searches service, address, alias and name", () => {
    const accounts = vaultAccounts(settings([connection("one"), connection("one"), connection("two")]));
    expect(accounts).toHaveLength(2);
    for (const query of ["EMAIL", " mail@EXAMPLE.com ", "work", "mailbox"]) expect(accountMatches(accounts[0], query)).toBe(true);
    expect(accountMatches(accounts[0], "missing")).toBe(false);
  });
});
