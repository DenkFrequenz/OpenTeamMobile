# Account setup and authorized computer work

This server extension exposes modern connector account fields and adds `values` to `AuthenticateMcpServer`. It saves values through the normal configuration service, keeps secrets in credential storage, and preserves omitted settings. Existing installation remains idempotent.

Agents can install the software needed for user-requested work using their existing computer privileges. A broken connector does not prohibit another authorized browser, CLI or provider API route. Existing authorization is reused; real provider authentication and the requested scope still apply.

`manifest.json` identifies the exact base and updated source hashes. Apply these files only to the matching OpenTeam source, then run the included account setup tests, contract tests and TypeScript checks, and rebuild server, worker and computer. Reload the services after active agent work has finished. The accompanying Android app saves current form values before connecting, including non-OAuth accounts. No credentials or deployment configuration are included.
