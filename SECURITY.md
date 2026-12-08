# Privacy and security

## Data storage and connections

The Android app encrypts sessions and local app data through Android Keystore. Model and service credentials entered in the app are sent to the server selected by the user. No account, personal server connection or provider key is bundled with the app.

The browser development mode uses sessionStorage instead of Android Keystore. It is a development environment, not the Android storage implementation.

The app contains no advertising or analytics SDK and does not send telemetry to DenkFrequenz. The selected server and any providers configured on it process requests under their own policies.

## Shared server features

Server administrators control their own installation and data. The server extensions provide a shared vault and shared model configuration for the team. They do not isolate unrelated tenants.

Back up the vault encryption key together with the encrypted vault and protect both. Access granted to agents applies to the selected shared values.

## Reporting a vulnerability

Do not post exploit details, credentials, private server addresses, conversations or unredacted logs in an issue.

If the repository's Security tab offers private vulnerability reporting, use that option. Otherwise, contact the maintainer through an existing private channel or open an issue requesting a private contact method without including the sensitive details.

Include the affected version, a minimal reproduction using synthetic data and the expected impact in the private report.

## Release handling

Signing keys, test accounts and real API credentials remain outside the repository. The source check detects common secret formats and prohibited files, but it does not replace review of source, release assets and history before publication.
