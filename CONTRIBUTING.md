# Contributing

Thank you for helping improve Open Team Mobile.

## Before changing the app

Check existing [issues](https://github.com/DenkFrequenz/OpenTeamMobile/issues) and describe the problem or proposed behavior. For larger changes, agree on the scope before implementation. Keep each pull request focused on one coherent change.

Follow the [build instructions](docs/BUILD.md) and the [interface guidelines](AGENTS.md). Use English for project documentation, issue titles and pull request descriptions. Keep the existing German and English interface translations consistent.

## Validation

Run the source check, unit tests, production build and relevant browser tests. For Android changes, also run the Android unit tests and release lint. Describe what you tested and any remaining limitations in your pull request.

Browser fixtures contain synthetic data and do not call a model provider. Real model acceptance tests are separate, manually started tests against your own dedicated server. Never supply real credentials to a pull request workflow.

## Data and dependencies

Do not add personal servers, provider keys, prepared accounts, signing keys or private logs. Examples must use reserved example domains or loopback addresses.

Document the origin, pinned version and modifications of any vendored source. Preserve existing license texts and attribution. New dependencies need a clear purpose and compatible license.

## Presentation

Keep English prose direct and readable. Avoid hyphens and dash punctuation in authored prose and visible titles. Preserve required syntax in commands, URLs, identifiers and original license texts.

Screenshots should show the actual app using synthetic data. Check account details, notifications and the status bar before attaching them. Do not commit raw device captures containing personal information.

## Submitting a change

Explain the problem, the resulting behavior and how it was checked. Include relevant screenshots for visual changes. Contributions are distributed under this project's license.

For a change users will notice, add a short entry to [CHANGELOG.md](CHANGELOG.md). Describe the fixed problem or improved behavior in plain language. Each release should link to that history and highlight its main changes on the repository home page.
