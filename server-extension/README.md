# Server extensions for Open Team Mobile

These sources extend **OpenTeam 0.0.21**, commit `3318520cfe6559d9f50a25ba9841115cd6f26648`. They contain no configuration from an existing server. Each operator supplies their own accounts, domain, database credentials and provider keys.

## Feature requirements

* Sign in, chats, agents, groups, routines, MCP and the computer view use OpenTeam protocol 2.
* The shared vault, custom HTTP services and TOTP require these extensions.
* Model probes, custom model providers, fallback models and shared reply language require these extensions.
* Computer restart and reset require the separate [native maintenance service](native/README.md).
* Native hosts can configure [server access context](native/HOST-ACCESS.md) for main agents and delegated workers, including existing administrative access.

The full app feature set requires the extensions. An unchanged upstream installation does not provide their additional HTTP routes. The Docker extension does not install native computer maintenance.

## Apply to your own source build

You need Git, Python 3.10 or later and the build requirements of the pinned OpenTeam version. The reference server uses Bun 1.4.2.

Start with a new, clean checkout alongside your OpenTeamMobile checkout:

```bash
git clone https://github.com/raghavpillai/openteam.git OpenTeamServer
git -C OpenTeamServer checkout 3318520cfe6559d9f50a25ba9841115cd6f26648
python3 OpenTeamMobile/server-extension/apply.py OpenTeamServer --check
python3 OpenTeamMobile/server-extension/apply.py OpenTeamServer
git -C OpenTeamServer diff --stat
```

Apply the account setup and mail delivery updates after the base extension and before building the runtime:

```bash
python3 OpenTeamMobile/server-extension/account-setup/apply.py OpenTeamServer --check
python3 OpenTeamMobile/server-extension/account-setup/apply.py OpenTeamServer
python3 OpenTeamMobile/server-extension/mail-delivery/apply.py OpenTeamServer --check
python3 OpenTeamMobile/server-extension/mail-delivery/apply.py OpenTeamServer
```

Each update validates all source hashes before writing. The required order is base extension, account setup, then mail delivery. Regenerate the bundled plugins with `bun --filter @openteam/plugins generate` before building the server, worker and computer.

The script validates the commit, original files and destination paths before writing. It does not access credentials or a running installation. A different or modified checkout is rejected. File mappings are documented in the script.

To check the runtime sources:

```bash
cd OpenTeamServer
bun install --frozen-lockfile --production --filter @openteam/computer --filter @openteam/server --filter @openteam/worker --filter @openteam/db
bun --filter @openteam/db db:generate
bun --filter @openteam/server build
bun --filter @openteam/worker build
bun --filter @openteam/computer build
bun test apps/computer/test/runtime/delivery-failure.test.ts apps/computer/test/fetch-provider.test.ts apps/computer/test/search-provider.test.ts
bun test packages/messaging/test/native-host-context.test.ts packages/messaging/test/platform-prompt.test.ts
```

## Docker deployment

The script adds `deploy/compose.mobile.yaml` to the server checkout. This overlay builds four images from the reviewed sources and adds a persistent vault volume. The original network isolation and storage structure remain in the base Compose configuration.

Configure your installation using the [official OpenTeam instructions](https://openteam.so/docs). Store environment values in a protected file outside both source repositories. Use your own random database password, control token, authentication secret and proxy secret. Authentication must be enabled and the public domain must have a valid HTTPS certificate.

For this source revision, set `OPENTEAM_VERSION=0.0.21` in that protected environment file. Keep the existing project name and persistent volumes when updating. The database update adds an optional account identity field; back up the database, agent files, assets and vault key before applying it.

Replace the example environment path with your own protected file:

```bash
cd OpenTeamServer
docker compose --env-file /secure/openteam.env -f deploy/compose.yaml -f deploy/compose.mobile.yaml config --quiet
docker compose --env-file /secure/openteam.env -f deploy/compose.yaml -f deploy/compose.mobile.yaml build
docker compose --env-file /secure/openteam.env -f deploy/compose.yaml -f deploy/compose.mobile.yaml up -d
```

For an existing installation, preserve its Compose project name and volumes and make a backup first. The overlay is not a migration tool. A new server needs its own account, model provider configuration and agents.

A different upstream commit requires a new integration review. The script does not apply changes blindly to newer versions.

## Data and interfaces

The vault uses `OPENTEAM_VAULT_DIR`, set to `/var/lib/openteam-vault` in Docker. A new AES key is generated on first use; no key is supplied in these sources. The key and encrypted vault use restricted file permissions. List responses omit secrets. Shared values are made available to authorized agent processes. Optional CVC and TOTP fields follow the permissions of their vault entry.

Model providers, probes and fallbacks use existing authentication and the server's persistent agent directory. Model probes call the selected provider and can incur usage costs. The app does not send these values to a central service operated by this project.

The Python helpers `shared_api.py`, `shared_totp.py` and `twocaptcha.py` are installed as immutable modules in the computer image. Final reply delivery uses the upstream 0.0.21 implementation. The older local delivery patch has been removed.

These are separately identifiable modifications to OpenTeam, distributed under GNU GPL version 3 only.

## Local checks

```bash
npm test
python3 -m unittest discover -s server-extension -p 'test_*.py'
python3 -m unittest discover -s server-extension/native -p test_computer_lifecycle.py
```

## Mail delivery update

The [mail delivery extension](mail-delivery/README.md) adds conversational draft approval, owner controlled standing permissions and HTML signatures with embedded images. Review remains enabled by default. It runs on the existing server and works with both editions of the Android client.
## Database provider constraints

The extension adds Tavily to both the search and page fetch catalogs. The database allowlists must include it too. `apply.py` now updates the three web provider constraints in `packages/db/prisma/sql/raw-schema.sql` along with the provider catalog. Apply the patched database schema using the documented upstream database deployment command before using the added provider.

For an existing installation, the six statements returned by `web_provider_schema.constraint_statements` update only those three constraints. Run them in one transaction. They preserve configured providers and keys, retain the existing checks for invalid providers and malformed rows, and require no server restart. Do not remove the constraints or reset provider data.
