import { describe, expect, it } from "vitest";
import { attachments, type AssetRef, type ChannelMessageView } from "../src/model";

const csv: AssetRef = {
  assetId: "a".repeat(64),
  fileName: "contacts.csv",
  mimeType: "text/csv",
  byteSize: 22738,
  kind: "text",
};
const message = (metadata: unknown) => ({ metadata }) as ChannelMessageView;

describe("persisted file references", () => {
  it("recognizes the singular reference sent by an agent", () => {
    expect(attachments(message({ kind: "send-message", type: "attachment", attachment: csv }))).toEqual([csv]);
  });
  it("preserves multiple client attachments and their order", () => {
    const pdf = { ...csv, assetId: "b".repeat(64), fileName: "report.pdf", mimeType: "application/pdf", kind: "pdf" };
    expect(attachments(message({ attachments: [csv, pdf] }))).toEqual([csv, pdf]);
  });
  it("merges both formats without rendering duplicate references", () => {
    const image = { ...csv, assetId: "c".repeat(64), fileName: "photo.png", mimeType: "image/png", kind: "image" };
    expect(attachments(message({ attachments: [csv, csv], attachment: csv }))).toEqual([csv]);
    expect(attachments(message({ attachments: [csv], attachment: image }))).toEqual([csv, image]);
  });
  it("ignores malformed metadata without inventing a download for plain text", () => {
    for (const data of [null, {}, { attachment: "contacts.csv" }, { attachments: {} },
      { attachment: { assetId: "../../other", fileName: "contacts.csv" } },
      { attachments: [null, { ...csv, kind: null }, { ...csv, byteSize: -1 }, { ...csv, mimeType: undefined }] }])
      expect(attachments(message(data))).toEqual([]);
  });
});
