# Automated checks

The [Checks workflow template](Checks.yml) runs source checks, unit tests, browser tests, server helper tests, Android lint and an unsigned Android build. It does not publish releases or require provider credentials.

The template is intentionally inactive in this initial repository setup. The account credential used to prepare the repository permits source uploads but does not include permission to add GitHub Actions workflows.

A maintainer with workflow permission can copy `automation/Checks.yml` to `.github/workflows/Checks.yml`. It then runs on pushes, pull requests and manual dispatch. Local equivalents are listed in the [build guide](../docs/BUILD.md).

Use synthetic fixtures in automation. Real model acceptance tests must remain separate from untrusted pull request code.
