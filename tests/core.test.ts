import { describe, it, expect } from "vitest";
import { normalizeServer, bytesToBase64, fromBase64 } from "../src/platform";
import { mergeMessages, type ChannelMessageView } from "../src/model";
import { createComputerControlController } from "../vendor/packages/client-core/src/computer-control";

describe("credentials only go to explicit secure origins", () => {
  it("normalizes HTTPS and refuses credentials, query strings and public HTTP", () => {
    expect(normalizeServer("team.example.org/")).toBe(
      "https://team.example.org",
    );
    for (const url of [
      "http://example.org",
      "https://user:pass@example.org",
      "https://example.org?token=x",
      "javascript:alert(1)",
      "file:///tmp/x",
    ])
      expect(() => normalizeServer(url)).toThrow();
    expect(normalizeServer("http://127.0.0.1:19889")).toBe(
      "http://127.0.0.1:19889",
    );
  });
  it("binary attachments survive bridge encoding", () => {
    const bytes = Uint8Array.from({ length: 22000 }, (_, i) => i % 256);
    expect(fromBase64(bytesToBase64(bytes))).toEqual(bytes);
  });
});
describe("message identity and large server cursors", () => {
  const m = (id: string, seq: string, clientId: string | null = null) =>
    ({
      id,
      sequence: seq,
      clientId,
      createdAt: "2026-01-01",
      channelId: "a",
      sender: "user",
      senderBotId: null,
      sourceRunId: null,
      content: id,
      metadata: {},
    }) as ChannelMessageView;
  it("deduplicates an optimistic row against a server echo", () => {
    expect(
      mergeMessages(
        [m("local", "1", "nonce")],
        [m("server", "2", "nonce")],
      ).map((m) => m.id),
    ).toEqual(["server"]);
  });
  it("sorts sequences beyond Number.MAX_SAFE_INTEGER without precision loss", () => {
    expect(
      mergeMessages(
        [m("b", "9007199254740993")],
        [m("a", "9007199254740992")],
      ).map((m) => m.id),
    ).toEqual(["a", "b"]);
  });
});
it("closing during control acquisition releases the exact acquired generation", async () => {
  let release: (value: any) => void = () => {};
  const calls: any[] = [];
  const c = createComputerControlController("device", (active, control) => {
    calls.push({ active, control });
    if (active) return new Promise((r) => (release = r));
    return Promise.resolve({
      humanTakeover: false,
      controlSession: null,
    } as any);
  });
  const taking = c.take();
  const closing = c.close();
  release({
    humanTakeover: true,
    controlSession: { id: "device", generation: 7 },
  });
  await Promise.all([taking, closing]);
  expect(calls).toEqual([
    { active: true, control: { controlId: "device", force: false } },
    { active: false, control: { controlId: "device", generation: 7 } },
  ]);
});
