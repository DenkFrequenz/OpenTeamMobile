# Optional computer maintenance

For native runtime descriptions and existing administrator access, see [Native host access](HOST-ACCESS.md). That configuration is independent of the optional maintenance service described below.

This implementation targets a native Linux host with systemd. It is not a Docker maintenance service and is not automatically installed by the app or the extension script.

## Host requirements

The source and systemd unit are provided as an operator template. They expect the services `openteam-computer.service` and `openteam-worker.service`, the service user `openteam`, the local OpenTeam API on port 8787 and the computer runtime on port 8790.

Review the data paths in `computer-lifecycle.py` against your host before installation. The API service must not stop with the computer through a systemd `Requires` dependency.

The service runs as root, listens only on `127.0.0.1:8794` and validates each session through OpenTeam authentication. The reverse proxy should forward only `/api/computer-lifecycle` to it. Set `OPENTEAM_PUBLIC_ORIGIN` for your HTTPS web origin when needed. The Android local origin is already supported. No account, password, personal hostname or shared maintenance key is included.

## Files and state

The unit expects the source at `/usr/local/lib/openteam/computer-lifecycle.py` and a state directory at `/var/lib/openteam-computer-manager`, owned by root with mode 0700.

Its `seed/` directory is an empty or operator prepared template for the new user directory. Base tools and server source must be read only to agents. No universal installer changes this host configuration automatically.

## Behavior

Restart interrupts current work and starts the computer runtime again. Reset recreates writable areas at `/home/box`, `/workspace` and `/srv/openteam/box-store`. It retains agent knowledge, model configuration in `.pi`, the vault and the database. Review the exact retention list in the source.

All agents share this environment. The app asks for confirmation before either action.

## Tests

```bash
python3 -m unittest discover -s server-extension/native -p test_computer_lifecycle.py
```

These tests use temporary directories. The separate `test_lifecycle_runtime.py` integration test requires a matching native test host and is not part of general automation.

Without the maintenance service, these controls remain unavailable. The regular computer view continues to use the standard OpenTeam interface.
