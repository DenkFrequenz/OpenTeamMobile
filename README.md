<p align="center">
  <img src="public/icon.svg" width="88" height="88" alt="Open Team Mobile icon">
</p>

<h1 align="center">Open Team Mobile</h1>
<p align="center"><strong>Your OpenTeam server, on Android.</strong><br>Version 1.0.9 · By DenkFrequenz</p>
<p align="center">
  <a href="https://github.com/DenkFrequenz/OpenTeamMobile/releases/tag/v1.0.9">Download APK</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="#getting-started">Get started</a> ·
  <a href="https://github.com/DenkFrequenz/OpenTeamMobile/issues">Help and feedback</a>
</p>

An independent, open source Android app for your own OpenTeam server. Bring your conversations, agents, groups, tasks and computer view together in one mobile workspace.

Use the speaker button beside a message to hear it read aloud. Pause, resume or stop beside that message. Under **Settings > Read aloud**, preview an installed Android voice and choose its speaking speed. Playback stops when leaving a chat and pauses when switching apps. Offline voices are preferred automatically; selected online voices connect to their speech provider. Message text is not rewritten or sent to agents for playback.

Tested server: **OpenTeam 0.0.21 with API protocol 2** and the included server extensions. See the [validation report](VALIDATION.md) for the integration test baseline.

The [mail delivery extension](server-extension/mail-delivery/README.md) adds draft approval through conversation, standing permissions and HTML signatures with embedded images. Draft review remains the default. This server update works with the existing Android app.

**You choose the server and the providers.** The app ships with no configured account, server connection or API credentials. It contains no advertising or analytics SDK and does not send telemetry to DenkFrequenz.

## What changed in 1.0.9

Saved service accounts, including email accounts configured by agents, now appear in the shared vault. Search by account or address and tap a row to open its existing settings. Saved passwords are clearly marked; leaving a password field empty preserves it. Disconnected accounts remain visible and failures to load accounts are reported.

Accounts use their existing server records. The vault overview does not retrieve password values or create duplicate credentials. It refreshes automatically after returning to the app and while open.

Read the [full changelog](CHANGELOG.md) for the release history or open the [latest release notes](https://github.com/DenkFrequenz/OpenTeamMobile/releases/tag/v1.0.9).

## What you can do

* Chat with your agents and manage your team.
* Organize group conversations, tasks and scheduled routines.
* Use voice messages, attachments and the remote computer view.
* Manage models, providers and connected services.
* Choose English or German and one of six visual themes.
* Keep sessions, message drafts and the local chat cache encrypted through Android Keystore.

Some features, including the shared vault and model fallback settings, require the included [server extensions](server-extension/README.md).

## Getting started

1. **Prepare your server.** Install OpenTeam on your own Linux server using the [official instructions](https://openteam.so/docs). Enable authentication and use a valid HTTPS certificate. Read the [compatibility guide](server-extension/README.md) before choosing a server version.
2. **Install the app.** Download `OpenTeamMobile1.0.9.apk` from the [1.0.9 release](https://github.com/DenkFrequenz/OpenTeamMobile/releases/tag/v1.0.9). Android 8 or later and a current Android System WebView are required. If Android asks, allow installation for the app used to open the APK.
3. **Follow the setup assistant.** Start with the welcome screen, choose your language, acknowledge the project and privacy information, prepare your server and enter your server address and account details.
4. **Connect your existing workspace.** Models, providers and settings are loaded from your server. Setup does not replace them or ask you to configure your provider keys again.
5. **Start a conversation.** Open an existing chat or create your first agent. You can manage additional services later in Settings.

The language selected during setup initially affects the local interface only. Signing out clears the session without filling in your password on the next visit.

## Your server and your data

There is no central account or relay service operated by this app. Conversations, attachments and requests go through the OpenTeam server you select. Your server can send requests to providers you configure, under their respective terms. Server hosting and provider usage may incur costs.

Background notifications connect to your server directly and do not require Google push messaging. The app does not automatically attach logs, account details or conversations to support requests.

Voice recording stays inside the message composer with a waveform, pause, resume, discard and send controls. Sending transcribes the recording through your configured server and sends the resulting message directly. Opening a chat clears its notification while other unread chats keep theirs.

Read the [privacy and security notes](SECURITY.md) for storage details and responsible reporting.

## Compatibility

The reference server is **OpenTeam 0.0.21 with API protocol 2**, pinned to commit `3318520cfe6559d9f50a25ba9841115cd6f26648`. Protocol compatibility is checked when connecting. Other server versions have not all been validated.

The [server extensions](server-extension/README.md) add the shared vault, custom HTTP services, TOTP, model probes, fallback models and shared reply language. Computer restart and reset require a separate optional service on a suitable native Linux host.

This is an independent project by **DenkFrequenz**. It is not an official OpenTeam app and is not affiliated with or endorsed by the [OpenTeam project](https://github.com/raghavpillai/openteam).

## Build and contribute

The complete app source, server extensions and test tools are included here.

* [Build the app](docs/BUILD.md)
* [Contribute a change](CONTRIBUTING.md)
* [Review validation results](VALIDATION.md)
* [Run Android acceptance tests](tests/acceptance/README.md)
* [Read about automated checks](automation/README.md)

## Help and feedback

Use [GitHub Issues](https://github.com/DenkFrequenz/OpenTeamMobile/issues) for app questions, bug reports and feature requests. The issue forms help you describe your device, app version and steps to reproduce a problem. Do not include passwords, API keys, private server addresses or unredacted logs.

## License and credits

The app is available under the **GNU General Public License, version 3 only**. See [LICENSE](LICENSE) for the full terms. You may inspect, use and modify the code under those terms.

OpenTeam, noVNC, fonts and other dependencies retain their respective licenses and attributions. See [third party notices](THIRD_PARTY_NOTICES.md) and [source modifications](vendor/MODIFICATIONS.md).
