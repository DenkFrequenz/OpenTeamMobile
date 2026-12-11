# Account setup and authorized computer work

This server extension exposes modern connector account fields and adds `values` to `AuthenticateMcpServer`. It saves values through the normal configuration service, keeps secrets in credential storage, and preserves omitted settings. Existing installation remains idempotent.

The shared authorization instructions apply to existing and newly created agents, delegated workers and background runs. They are included whether managed skills are enabled or disabled. Agents can install the software needed for user-requested work using their existing computer privileges. Explicit server tasks use the server's available authorized access. A broken connector does not prohibit another authorized browser, CLI or provider API route. Existing authorization is reused instead of asking the same question again. Explicit read-only assignments and actual provider authentication still apply.

Plugin installation, custom connector setup, provider workflow compatibility and computer-tool descriptions follow the same rules. No individual agent profile needs editing. Running services need reloading to pick up the changed code.

`manifest.json` identifies the exact base and updated source hashes. Apply these files only to the matching OpenTeam source, then run the included account setup tests, authorization prompt tests, contract tests and TypeScript checks, and rebuild server, worker and computer. Reload the services after active agent work has finished. The accompanying Android app saves current form values before connecting, including non-OAuth accounts. No credentials or deployment configuration are included.
