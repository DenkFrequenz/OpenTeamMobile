import { expect, test } from "bun:test";
import { Effect } from "effect";
import { parsePluginDefinition } from "@openteam/plugin-sdk";
import { referenceTool } from "@openteam/contracts/tool-contracts";
import { PluginService } from "../../src/services/plugin-service";
import { PluginConfiguration } from "../../src/services/plugin/configuration";
import { PluginQueries } from "../../src/services/plugin/queries";
import { pluginToolArguments } from "../../src/services/plugin/tool-arguments";
import { renderPluginResult } from "../../../../packages/contracts/src/plugin-tool-results";
import email from "../../../../packages/plugins/email/plugin.json";

const plugin = parsePluginDefinition({ ...email, skills: [] });
function fixture() {
  const connection: any = { id: "account", installationId: "install", connectorKey: "email", name: "Email", alias: "default", transport: "stdio", authType: "none", endpoint: "", status: "disconnected", runtimeGeneration: 0,
    configuration: { ...plugin.connections[0]!.configuration, values: { IMAP_SERVER: "auto", SMTP_SERVER: "auto" } }, credentials: {},
    installation: { id: "install", pluginKey: "email", status: "installed", manifest: plugin }, toolSnapshot: [] };
  const db: any = { pluginConnection: {
    findUnique: async () => structuredClone(connection), findMany: async () => [structuredClone(connection)],
    updateMany: async ({ data }: any) => { Object.assign(connection, data); connection.runtimeGeneration = 1; return { count: 1 }; },
  }, pluginInstallation: { findUnique: async () => ({ ...connection.installation, connections: [connection] }) } };
  const service: any = new PluginService(db);
  service.configuration = new PluginConfiguration(db, "http://localhost", async () => {});
  let authenticated = 0;
  service.authenticateFromAgent = () => { authenticated++; return Effect.succeed({ status: "ready", connectionId: "account" }); };
  return { connection, db, service, authenticated: () => authenticated };
}
test("the account tool accepts declared setup fields", () => {
  expect(referenceTool("AuthenticateMcpServer").inputSchema.properties.values.type).toBe("object");
  const guidance = referenceTool("AuthenticateMcpServer").description;
  expect(guidance).toContain("suitable CLI installed on the agent computer");
  expect(guidance).not.toContain("only way");
  expect(guidance).not.toContain("do not open");
});
test("GetPlugin lists modern account fields without stored values", async () => {
  const { db } = fixture();
  const queries = new PluginQueries(db, async () => [plugin], async () => plugin, "http://localhost");
  const detail: any = await queries.catalogDetail("email");
  const text = renderPluginResult("GetPlugin", detail, { plugin_id: "email" })!;
  expect(text).toContain("EMAIL_ADDRESS"); expect(text).toContain("EMAIL_PASSWORD");
  expect(text).toContain("AuthenticateMcpServer values");
});
test("existing account saves address and secret before authenticating without reinstalling", async () => {
  const { service, connection, authenticated } = fixture();
  const result = await service.executeAction("AuthenticateMcpServer", { connectionId: "account", values: { EMAIL_ADDRESS: "test@example.com", EMAIL_PASSWORD: "synthetic-password", IMAP_SERVER: "mail.example.com" } });
  expect(authenticated()).toBe(1);
  expect(connection.configuration.values.EMAIL_ADDRESS).toBe("test@example.com");
  expect(connection.configuration.values).not.toHaveProperty("EMAIL_PASSWORD");
  expect(connection.credentials.values.EMAIL_PASSWORD).toBe("synthetic-password");
  expect(connection.configuration.values.SMTP_SERVER).toBe("auto");
  expect(JSON.stringify(result)).not.toContain("synthetic-password");
});
test("omitted credentials remain saved", async () => {
  const { service, connection } = fixture(); connection.credentials = { values: { EMAIL_PASSWORD: "saved-password" } };
  await service.executeAction("AuthenticateMcpServer", { connectionId: "account", values: { EMAIL_ADDRESS: "test@example.com" } });
  expect(connection.credentials.values.EMAIL_PASSWORD).toBe("saved-password");
});
test("invalid account values never start authentication", async () => {
  const { service, authenticated } = fixture();
  await expect(service.executeAction("AuthenticateMcpServer", { connectionId: "account", values: { NOT_A_FIELD: "x" } })).rejects.toThrow();
  expect(authenticated()).toBe(0);
  for (const values of [[], null, { EMAIL_ADDRESS: {} }]) expect(() => pluginToolArguments("AuthenticateMcpServer", { values })).toThrow();
});
