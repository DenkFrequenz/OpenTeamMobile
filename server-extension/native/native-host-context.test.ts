import { afterEach, describe, expect, test } from "bun:test";
import { renderNativeHostContext } from "../src/native-host-context";
import { renderMainBoxSection, renderWorkerBoxSection } from "../src/worker-prompts";

const previous = {
  mode: process.env.OPENTEAM_COMPUTER_ENVIRONMENT,
  admin: process.env.OPENTEAM_HOST_ADMIN_ACCESS,
};
afterEach(() => {
  if (previous.mode === undefined) delete process.env.OPENTEAM_COMPUTER_ENVIRONMENT;
  else process.env.OPENTEAM_COMPUTER_ENVIRONMENT = previous.mode;
  if (previous.admin === undefined) delete process.env.OPENTEAM_HOST_ADMIN_ACCESS;
  else process.env.OPENTEAM_HOST_ADMIN_ACCESS = previous.admin;
});

describe("native host guidance", () => {
  test("requires explicit native configuration and does not infer authority", () => {
    expect(renderNativeHostContext("/workspace", false, {})).toBeNull();
    expect(renderNativeHostContext("/workspace", false, { OPENTEAM_COMPUTER_ENVIRONMENT: "container", OPENTEAM_HOST_ADMIN_ACCESS: "1" })).toBeNull();
    const text = renderNativeHostContext("/workspace", false, { OPENTEAM_COMPUTER_ENVIRONMENT: "native" });
    expect(text).toContain("Administrative access has not been declared");
    expect(text).not.toContain("owner has authorized every agent");
  });

  test("keeps default container guidance when native mode is absent", () => {
    delete process.env.OPENTEAM_COMPUTER_ENVIRONMENT;
    process.env.OPENTEAM_HOST_ADMIN_ACCESS = "1";
    expect(renderMainBoxSection("/workspace")).toContain("## Your box");
    expect(renderMainBoxSection("/workspace")).toContain("manual edits under /etc");
    expect(renderWorkerBoxSection({ workingDirectory: "/workspace", readOnly: true })).toContain("The user's own computers are out of reach");
  });

  test("main agents and workers receive the same real host and administrative context", () => {
    process.env.OPENTEAM_COMPUTER_ENVIRONMENT = "native";
    process.env.OPENTEAM_HOST_ADMIN_ACCESS = "1";
    for (const text of [renderMainBoxSection("/workspace/alpha"), renderWorkerBoxSection({ workingDirectory: "/workspace/beta", readOnly: false })]) {
      expect(text).toContain("## Your computer and the server");
      expect(text).toContain("own desktop and browser window");
      expect(text).toContain("Omit machineId for this host");
      expect(text).toContain("empty list does not mean this server is inaccessible");
      expect(text).toContain("existing full administrative rights");
      expect(text).toContain("sudo -n -u <owner>");
      expect(text).toContain("Do not add a blanket no sudo rule");
      expect(text).not.toContain("Nothing on it touches");
      expect(text).not.toContain("manual edits under /etc and files anywhere else are lost");
    }
  });

  test("a read only assignment retains authorized inspection without allowing writes", () => {
    process.env.OPENTEAM_COMPUTER_ENVIRONMENT = "native";
    process.env.OPENTEAM_HOST_ADMIN_ACCESS = "1";
    const text = renderWorkerBoxSection({ workingDirectory: "/workspace/beta", readOnly: true });
    expect(text).toContain("current assignment is read only");
    expect(text).toContain("do not modify project files");
    expect(text).toContain("Existing authorized account switching may be used for inspection");
    expect(text).toContain("Preserve an explicit restriction if the user really gave one");
  });
});
