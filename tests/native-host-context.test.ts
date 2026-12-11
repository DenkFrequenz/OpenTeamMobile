import { afterEach, describe, expect, it } from "vitest";
import { renderNativeHostContext } from "../server-extension/native/native-host-context";

const previousMode = process.env.OPENTEAM_COMPUTER_ENVIRONMENT;
const previousAdmin = process.env.OPENTEAM_HOST_ADMIN_ACCESS;
afterEach(() => {
  if (previousMode === undefined) delete process.env.OPENTEAM_COMPUTER_ENVIRONMENT;
  else process.env.OPENTEAM_COMPUTER_ENVIRONMENT = previousMode;
  if (previousAdmin === undefined) delete process.env.OPENTEAM_HOST_ADMIN_ACCESS;
  else process.env.OPENTEAM_HOST_ADMIN_ACCESS = previousAdmin;
});

describe("native host deployment context", () => {
  it("leaves other deployment types unchanged", () => {
    expect(renderNativeHostContext("/workspace", false, {})).toBeNull();
    expect(renderNativeHostContext("/workspace", false, {
      OPENTEAM_COMPUTER_ENVIRONMENT: "container", OPENTEAM_HOST_ADMIN_ACCESS: "1",
    })).toBeNull();
  });
  it("does not assume administrative access from native mode alone", () => {
    const text = renderNativeHostContext("/workspace", false, { OPENTEAM_COMPUTER_ENVIRONMENT: "native" });
    expect(text).toContain("Administrative access has not been declared");
    expect(text).not.toContain("owner has authorized every agent");
  });
  it("reads explicitly configured host access from the runtime environment", () => {
    process.env.OPENTEAM_COMPUTER_ENVIRONMENT = "native";
    process.env.OPENTEAM_HOST_ADMIN_ACCESS = "1";
    const text = renderNativeHostContext("/workspace/project", false);
    expect(text).toContain("/workspace/project");
    expect(text).toContain("Omit machineId for this host");
    expect(text).toContain("existing full administrative rights");
    expect(text).toContain("sudo -n -u <owner>");
    expect(text).toContain("Do not add a blanket no sudo rule");
  });
  it("preserves inspection scope without forbidding authorized account switching", () => {
    const text = renderNativeHostContext("/workspace", true, {
      OPENTEAM_COMPUTER_ENVIRONMENT: "native", OPENTEAM_HOST_ADMIN_ACCESS: "1",
    });
    expect(text).toContain("do not modify project files, permissions, services or host configuration");
    expect(text).toContain("Existing authorized account switching may be used for inspection");
    expect(text).toContain("Preserve an explicit restriction if the user really gave one");
  });
});
