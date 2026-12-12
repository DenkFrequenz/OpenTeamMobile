import type { PluginConnectionView, PluginSettingsView } from "@openteam/contracts";

export type VaultAccount = {
  id: string;
  service: string;
  identity: string;
  connection: PluginConnectionView;
};

/** Use the saved account, not a second password copy that can become stale. */
export function vaultAccounts(settings: PluginSettingsView): VaultAccount[] {
  const accounts = new Map<string, VaultAccount>();
  for (const installation of settings.installs) {
    for (const connection of installation.connections) {
      const details = connection.accountDetails;
      const identity = details?.verifiedIdentity || details?.verifiedDestination || details?.configuredTarget || "";
      const saved = connection.configured || connection.status === "ready" || !!identity;
      const account = connection.auth !== "none" || !!details || installation.pluginKey === "email" || installation.configuredEnvironment?.length > 0;
      if (!saved || !account) continue;
      accounts.set(connection.id, {
        id: connection.id,
        service: installation.name,
        identity,
        connection,
      });
    }
  }
  return [...accounts.values()].sort((a, b) =>
    `${a.service} ${a.connection.name} ${a.identity}`.localeCompare(`${b.service} ${b.connection.name} ${b.identity}`),
  );
}

export function accountMatches(account: VaultAccount, query: string): boolean {
  return [account.service, account.connection.name, account.connection.alias, account.identity]
    .join(" ").toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
}
