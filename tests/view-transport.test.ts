import { describe, expect, it } from "vitest";
import { createJsonTransport } from "../vendor/packages/client-core/src/http";

const first = "a".repeat(43), second = "b".repeat(43);
describe("OpenTeam 0.0.21 view transport", () => {
  it("reconstructs changed rows and retains unchanged chats", async () => {
    const accepts: string[] = [];
    const responses = [
      { _openteamView: { tag: first }, value: { chats: [{ id: "one" }, { id: "two" }], cursor: "1" } },
      { _openteamView: { tag: second, base: first, arrays: ["chats"] }, value: { chats: [1, { id: "three" }], cursor: "2" } },
    ];
    const transport = createJsonTransport({ baseUrl: "https://example.test", fetch: async (_url, init) => {
      accepts.push(new Headers(init?.headers).get("accept") ?? "");
      return Response.json(responses.shift());
    } });
    await transport.project("/api/v0/client-bootstrap");
    expect(await transport.project("/api/v0/client-bootstrap")).toEqual({ chats: [{ id: "two" }, { id: "three" }], cursor: "2" });
    expect(accepts).toEqual(["application/json; openteam-view=1", `application/json; openteam-view=${first}`]);
  });
  it("retries invalid deltas with a full view and accepts older servers", async () => {
    const accepts: string[] = [];
    const responses = [
      { _openteamView: { tag: second, base: first, arrays: ["chats"] }, value: { chats: [0] } },
      { chats: [{ id: "complete" }] },
    ];
    const transport = createJsonTransport({ baseUrl: "https://example.test", fetch: async (_url, init) => {
      accepts.push(new Headers(init?.headers).get("accept") ?? "");
      return Response.json(responses.shift());
    } });
    expect(await transport.project("/api/v0/client-bootstrap")).toEqual({ chats: [{ id: "complete" }] });
    expect(accepts).toEqual(["application/json; openteam-view=1", "application/json; openteam-view=1"]);
  });
  it("never reuses the previous account's view", async () => {
    let token = "first-account";
    const accepts: string[] = [];
    const transport = createJsonTransport({ baseUrl: "https://example.test", getAuthToken: () => token,
      fetch: async (_url, init) => {
        accepts.push(new Headers(init?.headers).get("accept") ?? "");
        return Response.json({ _openteamView: { tag: first }, value: { chats: [{ id: token }] } });
      } });
    await transport.project("/api/v0/client-bootstrap");
    token = "second-account";
    expect(await transport.project("/api/v0/client-bootstrap")).toEqual({ chats: [{ id: "second-account" }] });
    expect(accepts[1]).toBe("application/json; openteam-view=1");
  });
});
