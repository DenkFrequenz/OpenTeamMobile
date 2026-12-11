import { expect, test } from 'bun:test';
import { editExternalDraft, parseExternalDraft } from '../src/external-draft';
import { normalizeMainToolArguments } from '../src/reference-main-parsers';
import { referenceTool } from '../src/tool-contracts';

const mail = {
  platform: 'email', providerIdentifier: 'account', from: 'me@example.com',
  to: ['you@example.com'], subject: 'Signature', body: 'Hello\nStudio',
  htmlBody: '<p>Hello</p><img src="cid:studio.logo"><b>Studio</b>',
  attachments: ['/workspace/report.txt'],
  inlineAttachments: [{ path: '/workspace/logo.png', contentId: 'studio.logo' }],
};

test('the published tool contract and parser preserve HTML, inline files and plain text together', () => {
  const tool = referenceTool('DraftExternalMessage');
  expect(tool.inputSchema.properties.htmlBody).toBeDefined();
  expect(tool.inputSchema.properties.inlineAttachments).toBeDefined();
  const parsed = parseExternalDraft(normalizeMainToolArguments('DraftExternalMessage', mail));
  expect(parsed).toMatchObject(mail);
  expect(editExternalDraft(parsed, { subject: 'Updated subject' }).htmlBody).toBe(mail.htmlBody);
  const edited = editExternalDraft(parsed, { body: 'Edited greeting' });
  expect(edited.htmlBody).toBeUndefined();
  expect(edited.inlineAttachments).toBeUndefined();
  expect(edited.attachments).toEqual(['/workspace/report.txt', '/workspace/logo.png']);
});

test('invalid inline routing and excess files fail before delivery', () => {
  for (const contentId of ['bad\r\nInjected: header', '<logo>', 'logo with spaces']) {
    expect(() => parseExternalDraft({ ...mail, inlineAttachments: [{ path: '/workspace/logo.png', contentId }] })).toThrow();
  }
  expect(() => parseExternalDraft({ ...mail, inlineAttachments: [...mail.inlineAttachments, ...mail.inlineAttachments] })).toThrow('unique');
  expect(() => parseExternalDraft({ ...mail, htmlBody: undefined })).toThrow('require htmlBody');
  expect(() => parseExternalDraft({ ...mail, attachments: Array(10).fill('/workspace/report.txt') })).toThrow('at most 10');
  expect(() => parseExternalDraft({ platform: 'slack', providerIdentifier: 'a', target: 'chat', channelId: 'C123456789', body: 'hello', htmlBody: mail.htmlBody })).toThrow('does not belong');
});

test('conversation approval uses the existing draft id alone and one-off delivery preserves the review override', () => {
  const approval = { approvedDraftId: '4bacb012-9ee5-4db4-bf6c-fb85cad83520' };
  expect(normalizeMainToolArguments('DraftExternalMessage', approval)).toEqual(approval);
  expect(() => normalizeMainToolArguments('DraftExternalMessage', { ...approval, body: 'Different content' })).toThrow();
  expect(() => normalizeMainToolArguments('DraftExternalMessage', { approvedDraftId: 'not-an-id' })).toThrow();
  expect(parseExternalDraft(normalizeMainToolArguments('DraftExternalMessage', { ...mail, deliveryAuthorized: true, waitForReview: true })))
    .toMatchObject({ deliveryAuthorized: true, waitForReview: true });
});
