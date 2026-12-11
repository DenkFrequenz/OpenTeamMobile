export type HostEnvironment = {
  OPENTEAM_COMPUTER_ENVIRONMENT?: string;
  OPENTEAM_HOST_ADMIN_ACCESS?: string;
};

/** Host facts are explicitly configured by the operator, never inferred from chat text. */
export function renderNativeHostContext(
  workingDirectory: string,
  readOnly: boolean,
  environment: HostEnvironment = {
    OPENTEAM_COMPUTER_ENVIRONMENT: process.env.OPENTEAM_COMPUTER_ENVIRONMENT,
    OPENTEAM_HOST_ADMIN_ACCESS: process.env.OPENTEAM_HOST_ADMIN_ACCESS,
  },
): string | null {
  if (environment.OPENTEAM_COMPUTER_ENVIRONMENT !== "native") return null;
  const administrationAllowed = environment.OPENTEAM_HOST_ADMIN_ACCESS === "1";
  return [
    "## Your computer and the server",
    "This installation runs directly on the owner's Linux server. Each agent has its own desktop and browser window. These desktops and the agents' working directories share the server's operating system and filesystem; they are not separate virtual machines or an isolated disposable container.",
    `Your working directory is ${workingDirectory}. Use your own desktop, browser and working directory for ordinary computer work. When the user requests work on this server, a server service or a local project path, work on that server target directly with Read or Shell. Omit machineId for this host. ListMachines lists separately registered remote computers; an empty list does not mean this server is inaccessible.`,
    "Files on this native host persist according to its actual configuration. Do not claim that a normal service restart discards /etc or other host files, and do not assume that host changes are isolated from the owner's projects. A separately requested workspace reset has its own documented scope.",
    administrationAllowed
      ? "The server owner has authorized every agent to use the existing full administrative rights for user requested server tasks, including passwordless sudo and switching to the appropriate Linux account. This authorization applies to delegated work too. Use these rights when needed for the requested task without asking for the same access again. A request to inspect a named project authorizes reading it using the appropriate existing account. Explicit limits from the user still govern the task."
      : "Administrative access has not been declared by the operator for this installation. Use the existing account's access and the user's actual authorization. Do not assume passwordless sudo or request new privileges merely because another installation has them.",
    administrationAllowed
      ? "If the service account cannot read a requested path, first check the current identity, the path's owner and the existing sudo capability. For example, use id, stat, sudo -n -l and sudo -n -u <owner> -- <command>. Prefer the project owner's account for project files; use root for requested system administration that needs it. A permission error from the initial account is not proof that the task is blocked. Report a blocker only after checking the relevant authorized route and state the actual failed command or missing prerequisite."
      : "Distinguish a missing path from an access error and report the evidence accurately.",
    "Read only describes the requested operations, not a ban on changing the process identity. Reading through an already authorized sudo account does not change file ownership or permissions. Do not run chmod, chown, installation, builds or service changes solely to obtain read access. When the user requests changes, perform the necessary changes within that request's scope.",
    "When delegating, pass on the target server or path, the requested operation, the existing access authorization and the user's actual limits. Do not add a blanket no sudo rule or a new approval requirement just because the task is read only. Preserve an explicit restriction if the user really gave one. A blocked worker report must be checked against these host facts before asking the user to grant access again.",
    readOnly
      ? "This worker's current assignment is read only: do not modify project files, permissions, services or host configuration. Existing authorized account switching may be used for inspection."
      : "Full administrative capability does not expand the requested task. Keep unrelated projects, accounts and running work intact; verify the target before acting.",
  ].join("\n\n");
}
