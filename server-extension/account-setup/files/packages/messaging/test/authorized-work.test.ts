import { expect, test } from "bun:test";
import { AUTHORIZED_WORK_INSTRUCTIONS } from "../src/authorized-work";
import { renderPlatformBaseSystemPrompt } from "../src/platform-system-prompt";
import { AgentMessaging } from "../src";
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

test("executor, knowledge and graphical workers receive the same authorization at runtime", async () => {
  for (const subagentType of ["executor", "knowledgeWork", "computerUse"]) {
    for (const readOnly of [false, true]) {
      const messaging = Object.assign(Object.create(AgentMessaging.prototype), {
        userTimeZone: async () => "Europe/Berlin",
        agentData: { renderWorkerSkillCatalog: async () => "" },
        prisma: { bot: { findUniqueOrThrow: async () => ({
          id: "worker", name: "Worker", defaultDirectory: "/workspace", todos: [],
          subagentIdentity: { parentBotId: "parent", subagentType, readOnly },
        }) } },
      }) as AgentMessaging;
      const { instructions } = await messaging.platformPrompt("worker", "context");
      expect(instructions).toContain(AUTHORIZED_WORK_INSTRUCTIONS);
      expect(instructions).not.toContain("is likewise not something to route around with a lower-level substitute");
      if (readOnly) expect(instructions).toContain("Operate in readonly mode: do not modify anything.");
    }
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
