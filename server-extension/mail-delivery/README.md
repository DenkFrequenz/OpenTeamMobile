# Mail delivery and conversational approval

Email is prepared for review by default. A user can approve the displayed draft in conversation without pressing a second confirmation button. The agent calls DraftExternalMessage with approvedDraftId to deliver the existing saved draft. Repeated calls reuse its delivery state and cannot send a second copy.

An explicit instruction to send without review or a scoped standing permission can authorize one delivery through deliveryAuthorized. It does not change future preferences. An owner who wants all future messages from an agent sent without review can request that preference in conversation; UpdateProfile now accepts drafting_disabled in both directions. An explicit request for a preview still takes precedence. The shared instructions cover existing agents, new agents and delegated work.

Formatted mail accepts a plain body, a complete htmlBody, and inlineAttachments with path and contentId. The SMTP and Gmail connectors preserve these Content IDs in MIME. Files are copied into immutable storage before delivery. A plain text edit drops obsolete HTML and retains its images as ordinary attachments, so an edited greeting cannot silently send the old HTML greeting.

## Install on the supported source baseline

This extension follows the account setup extension included in this repository. Its manifest verifies the exact source baseline before any writes. It does not change live account preferences, send messages, access credentials or restart services.

```bash
python3 OpenTeamMobile/server-extension/mail-delivery/apply.py OpenTeamServer --check
python3 OpenTeamMobile/server-extension/mail-delivery/apply.py OpenTeamServer
cd OpenTeamServer
bun --filter @openteam/plugins generate
bun --filter @openteam/server build
bun --filter @openteam/worker build
bun --filter @openteam/computer build
```

Reload the server, worker and computer services at an idle boundary. The bundled Email package updates to 2.0.5 and refreshes the connected account using its existing credentials. No Android app update or database migration is required. Existing review preferences are retained.

## Validation

Run the included contract, messaging, SMTP and Gmail tests. Set OPENTEAM_TEST_DATABASE_URL to a separate test database for the server integration tests. These exercise default review, conversational approval, repeated delivery attempts, explicit previews, standing permissions, HTML, embedded images and immutable attachment snapshots. Test SMTP delivery uses an in memory transport and never sends mail to real recipients.
