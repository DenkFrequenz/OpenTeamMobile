#!/usr/bin/env python3
"""Apply the mobile extensions to a CLEAN checkout of the pinned upstream commit.

No deployment, service restarts, secrets or user data are accessed by this tool.
"""
import argparse
import json
from pathlib import Path
import subprocess

REVISION = "3c7cb2297e6175a49c2aa725030422b1d316f7d9"
HERE = Path(__file__).resolve().parent
FILES = {
    "shared-vault.ts": "apps/server/src/services/shared-vault.ts",
    "totp.ts": "apps/server/src/services/totp.ts",
    "api-service.ts": "apps/server/src/services/api-service.ts",
    "private-vault-routes.ts": "apps/server/src/routes/private-vault-routes.ts",
    "settings.integrated.ts": "apps/server/src/routes/settings.ts",
    "process-secrets.integrated.ts": "apps/server/src/services/process-secrets.ts",
    "plugin-queries.integrated.ts": "apps/server/src/services/plugin/queries.ts",
    "plugin-management.integrated.ts": "apps/server/src/services/plugin/management.ts",
    "app-service.integrated.ts": "apps/server/src/app-service.ts",
    "settings-service.integrated.ts": "apps/server/src/services/settings-service.ts",
    "computer-main.integrated.ts": "apps/computer/src/main.ts",
    "runtime.integrated.ts": "apps/computer/src/runtime.ts",
    "model-control.ts": "apps/computer/src/model-control.ts",
    "model-fallback.ts": "apps/computer/src/model-fallback.ts",
    "reply-preferences.ts": "apps/computer/src/reply-preferences.ts",
    "vault-instructions.ts": "apps/computer/src/vault-instructions.ts",
    "search-provider.integrated.ts": "apps/computer/src/search-provider.ts",
    "fetch-provider.integrated.ts": "apps/computer/src/fetch-provider.ts",
    "delivery-guard.ts": "apps/computer/src/runtime/delivery-guard.ts",
    "../vendor/packages/contracts/src/web-search.ts": "packages/contracts/src/web-search.ts",
    "shared_api.py": "mobile-tools/shared_api.py",
    "shared_totp.py": "mobile-tools/shared_totp.py",
    "twocaptcha.py": "mobile-tools/twocaptcha.py",
    "compose.mobile.yaml": "deploy/compose.mobile.yaml",
}


def prepare(root):
    def git(*args):
        return subprocess.check_output(["git", "-C", str(root), *args], text=True).strip()
    if git("rev-parse", "HEAD") != REVISION:
        raise ValueError("Wrong upstream revision; use the documented commit")
    if git("status", "--porcelain", "--untracked-files=all"):
        raise ValueError("Checkout is not clean. Use a separate, clean source checkout.")
    updates = {destination: (HERE / source).read_bytes() for source, destination in FILES.items()}

    def replace(file, old, new):
        value = updates[file].decode() if file in updates else (root / file).read_text()
        if value.count(old) != 1:
            raise ValueError(f"Upstream source differs: {file}")
        updates[file] = value.replace(old, new).encode()

    replace("apps/computer/src/runtime/events.ts", "  active.sentMessageCount += 1;",
            "  active.lastDeliveredAssistantOrdinal = active.assistantOrdinal;\n  active.sentMessageCount += 1;")
    replace("apps/computer/src/runtime/types.ts", "  assistantOrdinal: number;",
            "  assistantOrdinal: number;\n  lastDeliveredAssistantOrdinal?: number;")
    # Native deployment defaults must not bind the Docker service only to its own loopback.
    replace("apps/computer/src/main.ts", 'process.env.OPENTEAM_COMPUTER_HOST ?? "127.0.0.1"',
            'process.env.OPENTEAM_COMPUTER_HOST ?? "0.0.0.0"')
    dockerfile = "docker/computer.Dockerfile"
    updates[dockerfile] = ((root / dockerfile).read_text()
        + "\n# Open Team Mobile: read-only helper modules, no credentials.\n"
        + "COPY --chown=0:0 mobile-tools/ /usr/local/lib/openteam-tools/\n").encode()
    return updates


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkout", type=Path)
    parser.add_argument("--check", action="store_true", help="Validate only, without modifying files")
    args = parser.parse_args()
    root = args.checkout.resolve(strict=True)
    updates = prepare(root)
    for relative in updates:
        target = root / relative
        if not target.resolve().is_relative_to(root):
            raise ValueError("Destination leaves checkout")
    if not args.check:
        for relative, content in updates.items():
            target = root / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(content)
    print(json.dumps({"revision": REVISION, "files": len(updates), "applied": not args.check}))


if __name__ == "__main__":
    main()
