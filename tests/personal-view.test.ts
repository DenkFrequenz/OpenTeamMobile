import { describe, expect, it } from "vitest";
import { clearViewHistory, emptyPersonalView, filterBootstrap, visibleMessage } from "../src/personal-view";
import type { ChannelMessageView, ClientBootstrapView } from "../src/model";
const message = (id: string, seq: string, channelId = "one", createdAt = "2026-01-01T10:00:00.000Z") => ({ id, sequence: seq, channelId, createdAt, content: "private text" }) as ChannelMessageView;

describe("persistent personal deletion", () => {
  it("keeps exact large sequence numbers and shows newer messages even with a corrected server clock", () => {
    const view = clearViewHistory(emptyPersonalView(), "one", [message("last", "90071992547409930")]);
    expect(visibleMessage(view, message("older", "90071992547409929"))).toBe(false);
    expect(visibleMessage(view, message("last", "90071992547409930"))).toBe(false);
    expect(visibleMessage(view, message("new", "90071992547409931", "one", "2025-01-01T10:00:00.000Z"))).toBe(true);
    expect(visibleMessage(view, message("other", "1", "two"))).toBe(true);
  });
  it("filters a deleted message after stale server responses without deleting neighbours", () => {
    const view = { ...emptyPersonalView(), messages: { secret: "one" } };
    expect(visibleMessage(view, message("secret", "3"))).toBe(false);
    expect(visibleMessage(view, message("keep", "4"))).toBe(true);
    expect(JSON.stringify(view)).not.toContain("private text");
  });
  it("never moves an existing history boundary backwards", () => {
    let view = clearViewHistory(emptyPersonalView(), "one", [message("a", "20")]);
    view = clearViewHistory(view, "one", [message("b", "10")]);
    expect(view.cleared.one.sequence).toBe("20");
  });
  it("applies the same cutoff to search and file records without sequences", () => {
    const view = clearViewHistory(emptyPersonalView(), "one", [message("a", "20")]);
    expect(visibleMessage(view, { id: "file", channelId: "one", createdAt: "2026-01-01T09:00:00.000Z" })).toBe(false);
    expect(visibleMessage(view, { id: "file-new", channelId: "one", createdAt: "2026-01-01T11:00:00.000Z" })).toBe(true);
  });
  it("hides a chat separately from its agent, and preserves per-message deletions in other chats", () => {
    const view = clearViewHistory({ ...emptyPersonalView(), messages: { a: "one", b: "two" } }, "one", [message("a", "20")], true);
    expect(view.chats.one).toBe(true);
    expect(view.bots).toEqual({});
    expect(view.messages).toEqual({ b: "two" });
  });
  it("suppresses a removed agent even if a stale bootstrap brings it back", () => {
    const view = { ...emptyPersonalView(), bots: { bot: "one" } };
    const bootstrap = { bots: [{ id: "bot", dmChannelId: "one" }, { id: "other", dmChannelId: "two" }], channels: [{ id: "one", members: [] }, { id: "group", members: [{ botId: "bot" }, { botId: "other" }] }], latestMessages: [message("a", "20")], activeRuns: [{ botId: "bot", channelId: "one" }] } as unknown as ClientBootstrapView;
    const filtered = filterBootstrap(view, bootstrap);
    expect(filtered.bots.map(b => b.id)).toEqual(["other"]);
    expect(filtered.channels.map(c => c.id)).toEqual(["group"]);
    expect(filtered.channels[0].members.map(m => m.botId)).toEqual(["other"]);
    expect(filtered.latestMessages).toEqual([]);
    expect(filtered.activeRuns).toEqual([]);
    expect(bootstrap.bots).toHaveLength(2);
  });
});
