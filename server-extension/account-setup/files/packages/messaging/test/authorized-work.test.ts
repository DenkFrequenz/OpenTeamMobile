import { expect, test } from "bun:test";
import { AUTHORIZED_WORK_INSTRUCTIONS } from "../src/authorized-work";
import { renderPlatformBaseSystemPrompt } from "../src/platform-system-prompt";
import { renderWorkerBoxSection } from "../src/worker-prompts";
import { referenceTool } from "../../contracts/src/tool-contracts";
import { PLUGIN_WORKFLOW_HOST_CONTEXT } from "../../contracts/src/plugin-workflows";

test("existing and new main agents get authorization guidance in both skill modes", () => {
  for (const managedSkills of [false, true]) {
    for (let creation = 0; creation < 2; creation++) {
      const prompt = renderPlatformBaseSystemPrompt({ managedSkills });
      expect(prompt).toContain(AUTHORIZED_WORK_INSTRUCTIONS);
      expect(prompt).not.toContain("Don't change, post, delete, or send anything on the user's behalf without explicit confirmation in chat.");
    }
  }
});

test("background runs inherit the same task authorization", () => {
  expect(renderPlatformBaseSystemPrompt({ automationRun: "Authorized scheduled task" })).toContain(AUTHORIZED_WORK_INSTRUCTIONS);
});

test("workers get setup capabilities while preserving explicit assignment limits", () => {
  for (const readOnly of [false, true]) {
    const text = renderWorkerBoxSection({ workingDirectory: "/workspace/project", readOnly });
    expect(text).toContain(AUTHORIZED_WORK_INSTRUCTIONS);
    expect(text).toContain("Preserve explicit limits such as read-only assignments");
  }
});

test("plugin and custom connector setup reuse already granted authorization", () => {
  for (const name of ["InstallPlugin", "AddMcpServer"]) {
    const description = referenceTool(name).description;
    expect(description).toContain("already authorized");
    expect(description).not.toContain("Confirm with a question widget first");
    expect(description).not.toContain("Ask in one widget first");
  }
  expect(referenceTool("InstallPlugin").description).not.toContain("ask the user for secrets like API keys");
});

test("provider workflow text cannot impose a second approval or connector-only route", () => {
  expect(PLUGIN_WORKFLOW_HOST_CONTEXT).toContain("Existing task authorization takes precedence");
  expect(PLUGIN_WORKFLOW_HOST_CONTEXT).not.toContain("A workflow's confirmation steps apply");
  expect(PLUGIN_WORKFLOW_HOST_CONTEXT).toContain("authorized browser, API or CLI");
});
