# Native host access

OpenTeam normally describes a separate container. A native installation instead runs directly on its Linux server. Each agent still has its own desktop and working directory, but these share the host operating system and filesystem.

The mobile extension provides an optional native description for main agents and executing workers. It distinguishes ordinary work in the agent's workspace from a user requested task on a server project or service. It also explains that an empty list of registered remote computers says nothing about access to the local host.

## Configuration

Apply the extension to the documented upstream revision and rebuild the server and worker. Set the following variable in both services' environment when they actually use a native computer runtime:

```ini
OPENTEAM_COMPUTER_ENVIRONMENT=native
```

If the server owner has authorized the agents to use already configured administrative access for requested server work, also set:

```ini
OPENTEAM_HOST_ADMIN_ACCESS=1
```

These settings describe the deployment and its existing authorization. They do not install sudo, change Unix permissions, grant new privileges or allow unrelated actions. Do not enable the second setting on an installation without the corresponding authorization and access. Container installations keep the original description by default.

The native description tells agents to use the appropriate existing Linux account, including `sudo -n -u <owner>`, when a requested project needs it. A read only assignment still prohibits writes; it does not prohibit an authorized identity switch for reading. The same instructions are delivered to delegated workers. An explicit restriction from the user remains in force.

## Activation and verification

Restart the rebuilt server and worker during an idle period. The computer runtime and the Linux host do not need a restart for this change. Existing conversations receive the new system instructions on their next run; their history is retained. An already running model turn continues with the instructions it received at its start.

From the patched OpenTeam source, run:

```bash
bun test packages/messaging/test/native-host-context.test.ts packages/messaging/test/platform-prompt.test.ts
```

The tests cover the unchanged container default, main agents, delegated workers, read only tasks, explicit administrator authorization and its absence. Before relying on the deployment, verify the actual service account and its permitted `sudo` commands on that host. These checks do not guarantee that a model will never make an incorrect judgment.

This server correction is compatible with the existing mobile clients using OpenTeam 0.0.21 and API protocol 2. It does not change the app package or the protocol.
