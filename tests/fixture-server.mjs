// Protocol fixture only. It never invokes a model and is never bundled into the app.
import http from "node:http";
import { createHash, randomUUID } from "node:crypto";
import { WebSocketServer } from "ws";

const port = Number(process.env.FIXTURE_PORT || 19889),
  now = () => new Date().toISOString();
let counter = 100,
  snapshot,
  deliveries,
  requests,
  files,
  routines,
  plugins,
  skills,
  dropNext = false,
  control = null;
let vncInputs = [];
let maintenance = null;
const event = () => String(++counter);
let modelFallbacks = [];
let replyPreferences = { language: "de", revision: 0 };
let webSettings = {
  search: { selected: null, providers: {} },
  fetch: {
    selected: "builtin",
    providers: { builtin: { secretSaved: false, ready: true, check: null } },
  },
};
const bot = (id, name, title, color) => ({
  id,
  name,
  title,
  description: `Testdaten: ${title}`,
  instructions: "",
  icon: { mira: "goggles", leo: "terminal", nora: "bulb" }[id] ?? "classic",
  color,
  hasAvatar: false,
  notificationsEnabled: true,
  hiddenFromSidebar: false,
  draftingDisabled: false,
  draftAllowedRecipients: [],
  defaultDirectory: "/workspace",
  status: "active",
  onboardingStatus: "completed",
  onboardingVersion: 1,
  onboardingCompletedAt: now(),
  provisioningError: null,
  createdAt: now(),
  updatedAt: now(),
  conversationId: `conv-${id}`,
  dmChannelId: `dm-${id}`,
});
const channel = (b) => ({
  id: b.dmChannelId,
  kind: "bot_dm",
  name: b.name,
  description: "",
  hasAvatar: false,
  directKey: b.id,
  workingDirectory: "/workspace",
  members: [{ botId: b.id, ordinal: 0 }],
  unreadCount: 0,
  createdAt: now(),
  updatedAt: now(),
});
function message(
  channelId,
  content,
  sender = "agent",
  metadata = {},
  clientId = null,
) {
  return {
    id: randomUUID(),
    clientId,
    sequence: event(),
    channelId,
    sender,
    senderBotId:
      sender === "agent"
        ? (snapshot.bots.find((b) => b.dmChannelId === channelId)?.id ?? "mira")
        : null,
    sourceRunId: null,
    content,
    metadata,
    createdAt: now(),
  };
}
function reset() {
  maintenance = null;
  vncInputs = [];
  modelFallbacks = [];
  webSettings = {
    search: { selected: null, providers: {} },
    fetch: {
      selected: "builtin",
      providers: { builtin: { secretSaved: false, ready: true, check: null } },
    },
  };
  replyPreferences = { language: "de", revision: 0 };
  counter = 100;
  const bots = [
    bot("mira", "Mira", "Recherche & Strategie", "#83e7c5"),
    bot("leo", "Leo", "Entwicklung & Technik", "#a8b7ff"),
    bot("nora", "Nora", "Texte & Gestaltung", "#f4bd86"),
  ];
  snapshot = {
    cursor: String(counter),
    workspace: {
      root: "/workspace",
      sharedDirectory: "/workspace/shared",
      botsDirectory: "/workspace/bots",
    },
    bots,
    channels: bots.map(channel),
    latestMessages: [],
    activeRuns: [],
    channelRounds: [],
    subagents: [],
    runtime: {
      server: "ready",
      database: "ready",
      queue: "ready",
      computer: "ready",
      inference: "ready",
      transcription: "configured",
    },
    capabilities: {
      uploads: {
        maxAttachmentsPerMessage: 20,
        maxRegularBytes: 26214400,
        maxVideoBytes: 209715200,
      },
    },
  };
  snapshot.latestMessages.push(
    message(
      "dm-mira",
      "Guten Morgen! Deine Recherche ist fertig.\n\n## Drei nächste Schritte\n\n1. Angebote vergleichen\n2. Die besten Ideen auswählen\n3. Gemeinsam den Plan umsetzen\n\n**Alle Ergebnisse bleiben in deinem Team.**",
    ),
  );
  snapshot.latestMessages.push(
    message(
      "dm-leo",
      "Der erste Entwurf ist bereit. Ich habe auch die offenen Punkte notiert.",
    ),
  );
  snapshot.latestMessages.push(
    message("dm-nora", "Woran möchtest du heute arbeiten?"),
  );
  deliveries = new Map();
  requests = [];
  files = new Map();
  routines = [];
  plugins = [];
  skills = [];
  dropNext = false;
  control = null;
}
reset();
const status = () => ({
  botId: "mira",
  state: "ready",
  width: 320,
  height: 200,
  display: 1,
  viewerUrl: "",
  humanTakeover: !!control,
  controlSession: control,
  controlPending: false,
  agentInputPaused: false,
  apps: ["chromium", "terminal"],
  browserProfileScope: "computer",
  browserSessionScope: "computer",
  browserSessionMechanism: "shared-profiles",
  browserStateCoverage: [],
  browserTargetRouting: "bot-owned-tabs",
});
const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
  "access-control-allow-headers": "authorization,content-type,x-file-name",
  "access-control-expose-headers": "set-auth-token",
};
function respond(res, body, code = 200, headers = {}) {
  res.writeHead(code, {
    "content-type": "application/json",
    ...cors,
    ...headers,
  });
  res.end(JSON.stringify(body));
}
const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, `http://127.0.0.1:${port}`),
    p = u.pathname,
    m = req.method;
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks);
  let input = {};
  try {
    input = JSON.parse(raw.toString() || "{}");
  } catch {}
  if (m === "OPTIONS") {
    respond(res, {});
    return;
  }
  if (p === "/__test/reset") {
    reset();
    respond(res, { ok: true });
    return;
  }
  if (p === "/__test/state") {
    respond(res, { snapshot, requests, routines, control, vncInputs, maintenance });
    return;
  }
  if (p === "/__test/notify") {
    const c = snapshot.channels.find(c => c.id === input.channelId);
    const msg = message(c.id, "New notification test message");
    snapshot.latestMessages.push(msg);
    c.unreadCount++;
    c.notificationState ??= { channelId: c.id, lastReadSequence: "0", lastReadNotificationSequence: "0", notificationCursor: "0", notifications: [], activityUnreadCount: 0 };
    c.notificationState.notificationCursor = String(counter);
    c.notificationState.notifications.push({ channelId: c.id, botId: c.members[0].botId, kind: "message", title: c.name, body: msg.content, messageSequence: msg.sequence, notificationSequence: String(counter) });
    event();
    respond(res, msg);
    return;
  }
  if (p === "/__test/frame") {
    for (const ws of wss.clients) ws.send(desktopFrame(input.color ?? 180));
    respond(res, { ok: true });
    return;
  }
  if (p === "/__test/drop-next") {
    dropNext = true;
    respond(res, { ok: true });
    return;
  }
  if (p === "/__test/inject") {
    snapshot.latestMessages.push(
      message(
        input.channelId ?? "dm-mira",
        input.content ?? "",
        input.sender ?? "agent",
        input.metadata ?? {},
      ),
    );
    respond(res, { ok: true });
    return;
  }
  if (p === "/api/auth/config") {
    respond(res, { mode: "required" });
    return;
  }
  if (p === "/api/auth/login") {
    if (input.username !== "tester" || input.password !== "test-password") {
      respond(res, { message: "Benutzername oder Passwort falsch" }, 401);
      return;
    }
    respond(
      res,
      {
        user: {
          id: "fixture-owner",
          username: "tester",
          name: "Testkonto",
          email: "test@example.invalid",
        },
      },
      200,
      { "set-auth-token": "fixture-token" },
    );
    return;
  }
  if (req.headers.authorization !== "Bearer fixture-token") {
    respond(res, { error: { message: "Unauthorized" } }, 401);
    return;
  }
  if (p === "/api/auth/sign-out") {
    respond(res, { success: true });
    return;
  }
  requests.push({ method: m, path: p, body: input, bytes: raw.length });
  if (p === "/api/computer-lifecycle") {
    if (m === "POST") {
      if (input.confirmation !== "shared-computer" || !["restart", "reset"].includes(input.action)) {
        respond(res, { error: { code: "invalid_request" } }, 400); return;
      }
      maintenance = { id: input.requestId, action: input.action, state: "running", phase: "starting", error: null };
      control = null;
      const current = maintenance;
      setTimeout(() => { if (maintenance === current) maintenance = { ...current, state: "completed", phase: "ready" }; }, 2200);
    }
    respond(res, { version: 1, scope: "shared-computer", supported: ["restart", "reset"], job: maintenance });
    return;
  }
  if (p === "/api/v0/reply-preferences") {
    if (m === "PATCH") {
      if (!["de", "en"].includes(input.language)) {
        respond(res, { error: { message: "Invalid language" } }, 400);
        return;
      }
      if (input.expectedRevision !== replyPreferences.revision) {
        respond(res, { error: { message: "Conflict" } }, 409);
        return;
      }
      replyPreferences = {
        language: input.language,
        revision: replyPreferences.revision + 1,
      };
    }
    respond(res, replyPreferences);
    return;
  }
  if (p === "/api/v0/system/version") {
    respond(res, {
      releaseVersion: "0.0.20",
      apiProtocolVersion: 2,
      minimumClientVersion: "0.0.0",
      maximumClientVersionExclusive: "0.1.0",
      recommendedClientVersion: "0.0.20",
    });
    return;
  }
  if (p === "/api/v0/client-bootstrap") {
    respond(res, { ...snapshot, cursor: String(counter) });
    return;
  }
  if (p === "/api/v0/events/poll") {
    const answer = () =>
      respond(res, {
        events:
          Number(u.searchParams.get("after")) < counter
            ? [
                {
                  sequence: String(counter),
                  topic: "channel.message.updated",
                  entityId: "dm-mira",
                  createdAt: now(),
                  payload: {},
                },
              ]
            : [],
      });
    if (Number(u.searchParams.get("waitMs")) > 0) {
      const t = setTimeout(answer, 800);
      res.on("close", () => clearTimeout(t));
    } else answer();
    return;
  }
  if (p.endsWith("/history")) {
    const id = p.split("/")[4];
    respond(res, {
      channelId: id,
      messages: snapshot.latestMessages.filter((m) => m.channelId === id),
      threadContext: [],
      threadContextTruncated: false,
      beforeSequence: null,
      hasMore: false,
      revision: String(counter),
    });
    return;
  }
  if (p.endsWith("/client-state")) {
    respond(res, {
      channelId: p.split("/")[4],
      revision: String(counter),
      runs: snapshot.activeRuns,
      runItems: [],
      subagents: [],
      channelRounds: [],
      truncated: {},
    });
    return;
  }
  if (p.includes("/message-deliveries/")) {
    const id = p.split("/").at(-1),
      msg = deliveries.get(id);
    respond(res, {
      clientId: id,
      status: msg ? "accepted" : "not_found",
      acceptedAtMs: msg ? Date.now() : null,
      message: msg ?? null,
    });
    return;
  }
  if (p.endsWith("/read")) {
    const c = snapshot.channels.find(c => c.id === p.split("/")[4]);
    const state = c?.notificationState;
    if (state) {
      const read = String(Math.max(Number(state.lastReadSequence), Number(input.throughSequence ?? counter)));
      const activity = String(Math.max(Number(state.lastReadNotificationSequence), Number(input.throughNotificationSequence ?? state.notificationCursor)));
      if (read !== state.lastReadSequence || activity !== state.lastReadNotificationSequence) {
        state.lastReadSequence = read;
        state.lastReadNotificationSequence = activity;
        c.unreadCount = state.notifications.filter(n => Number(n.messageSequence) > Number(read)).length;
        event();
      }
    }
    respond(res, {
      channelId: p.split("/")[4],
      lastReadSequence: state?.lastReadSequence ?? input.throughSequence ?? String(counter),
      lastReadNotificationSequence: state?.lastReadNotificationSequence,
      unreadCount: c?.unreadCount ?? 0,
    });
    return;
  }
  if (p.endsWith("/messages") && m === "POST") {
    let c = p.split("/")[4];
    if (p.includes("/conversations/"))
      c = snapshot.bots.find((b) => b.conversationId === c)?.dmChannelId;
    let msg = deliveries.get(input.clientId);
    if (!msg) {
      msg = message(
        c,
        input.content,
        "user",
        {
          attachments: input.attachments ?? [],
          ...(input.replyToMessageId
            ? { replyTo: input.replyToMessageId }
            : {}),
        },
        input.clientId,
      );
      snapshot.latestMessages.push(msg);
      deliveries.set(input.clientId, msg);
    }
    if (dropNext) {
      dropNext = false;
      res.writeHead(202, {
        "content-type": "application/json",
        "content-length": "100000",
        ...cors,
      });
      res.write('{"message":');
      setTimeout(() => res.destroy(), 40);
      return;
    }
    respond(res, { message: msg }, 202);
    return;
  }
  if (p === "/api/v0/bots" && m === "POST") {
    const b = {
      ...bot(randomUUID(), input.name, input.title, input.color),
      ...input,
    };
    snapshot.bots.push(b);
    snapshot.channels.push(channel(b));
    event();
    respond(res, b, 201);
    return;
  }
  if (/^\/api\/v0\/bots\/[^/]+$/.test(p) && m === "PATCH") {
    const b = snapshot.bots.find((b) => b.id === p.split("/")[4]);
    Object.assign(b, input);
    event();
    respond(res, b);
    return;
  }
  if (/^\/api\/v0\/bots\/[^/]+$/.test(p) && m === "DELETE") {
    snapshot.bots = snapshot.bots.filter((b) => b.id !== p.split("/")[4]);
    event();
    respond(res, {});
    return;
  }
  if (p.endsWith("/memories")) {
    respond(res, {
      botId: p.split("/")[4],
      memories: [
        {
          id: "memory-1",
          kind: "profile",
          content: "Bevorzugt klare Antworten auf Deutsch.",
          createdAt: Date.now(),
        },
      ],
      total: 1,
      limit: 1000,
    });
    return;
  }
  if (p === "/api/v0/channels" && m === "POST") {
    const c = {
      id: randomUUID(),
      kind: "group",
      name: input.name,
      description: "",
      hasAvatar: false,
      members: input.botIds.map((id, i) => ({ botId: id, ordinal: i })),
      createdAt: now(),
      updatedAt: now(),
      directKey: null,
      workingDirectory: "/workspace",
    };
    snapshot.channels.push(c);
    event();
    respond(res, c, 201);
    return;
  }
  if (p.endsWith("/profile") || p.endsWith("/members")) {
    const c = snapshot.channels.find((c) => c.id === p.split("/")[4]);
    if (input.name) c.name = input.name;
    if (input.description !== undefined) c.description = input.description;
    if (input.botIds)
      c.members = input.botIds.map((id, i) => ({ botId: id, ordinal: i }));
    event();
    respond(res, c);
    return;
  }
  if (p.endsWith("/routines") && m === "GET") {
    respond(
      res,
      routines.filter((r) => r.ownerId === p.split("/")[4]),
    );
    return;
  }
  if (p.endsWith("/routines") && m === "POST") {
    const r = {
      ...input,
      id: randomUUID(),
      ownerId: p.split("/")[4],
      ownerKind: p.includes("/bots/") ? "bot" : "group",
      revision: 1,
      timezone: "Europe/Berlin",
      schedules: [input.schedule],
      scheduleKind: "cron",
      nextRunAt: now(),
      createdAt: now(),
      updatedAt: now(),
      latestExecution: null,
    };
    routines.push(r);
    respond(res, r, 201);
    return;
  }
  if (p.includes("/routines/") && m === "PATCH") {
    const r = routines.find((r) => r.id === p.split("/")[4]);
    Object.assign(r, input, { revision: r.revision + 1 });
    respond(res, r);
    return;
  }
  if (p.includes("/routines/") && /\/(pause|resume)$/.test(p)) {
    const r = routines.find((r) => r.id === p.split("/")[4]);
    r.enabled = p.endsWith("/resume");
    r.revision++;
    respond(res, r);
    return;
  }
  if (p.includes("/routines/") && p.endsWith("/executions")) {
    respond(res, []);
    return;
  }
  if (p.includes("/routines/") && m === "DELETE") {
    routines = routines.filter((r) => r.id !== p.split("/")[4]);
    respond(res, {});
    return;
  }
  if (p === "/api/v0/assets" && m === "POST") {
    const assetId = createHash("sha256").update(raw).digest("hex"),
      fileName = decodeURIComponent(req.headers["x-file-name"] ?? "Datei"),
      mimeType = req.headers["content-type"] ?? "application/octet-stream";
    const asset = {
      assetId,
      fileName,
      mimeType,
      byteSize: raw.length,
      kind: mimeType.startsWith("image/")
        ? "image"
        : mimeType === "application/pdf"
          ? "pdf"
          : "file",
    };
    files.set(assetId, { asset, raw });
    respond(res, asset, 201);
    return;
  }
  if (p.startsWith("/api/v0/assets/")) {
    const f = files.get(p.split("/").at(-1));
    if (!f) {
      respond(res, {}, 404);
      return;
    }
    res.writeHead(200, { ...cors, "content-type": f.asset.mimeType });
    res.end(f.raw);
    return;
  }
  if (p.endsWith("/library")) {
    const id = p.split("/")[4];
    respond(res, {
      items: snapshot.latestMessages
        .filter((m) => m.channelId === id)
        .flatMap((m) =>
          (m.metadata.attachments ?? []).map((a) => ({
            id: a.assetId,
            messageId: m.id,
            attachment: a,
            createdAt: m.createdAt,
          })),
        ),
      nextCursor: null,
    });
    return;
  }
  if (p === "/api/v0/transcriptions") {
    respond(res, { text: "Bitte fasse die neuesten Ergebnisse zusammen." });
    return;
  }
  if (p === "/api/v0/search") {
    const q = (u.searchParams.get("q") ?? "").toLowerCase();
    respond(res, {
      query: q,
      results: snapshot.latestMessages
        .filter((m) => m.content.toLowerCase().includes(q))
        .map((m) => ({
          id: m.id,
          kind: "message",
          title: "Treffer im Chat",
          subtitle: m.content,
          channelId: m.channelId,
          messageId: m.id,
          botId: m.senderBotId,
          url: null,
          createdAt: m.createdAt,
        })),
    });
    return;
  }
  if (
    /\/channel-messages\/[^/]+\/(widget-response|widget-dismiss|secret|user-form|reaction)$/.test(
      p,
    )
  ) {
    const msg = snapshot.latestMessages.find((m) => m.id === p.split("/")[4]);
    if (p.endsWith("/widget-response"))
      msg.metadata.respondedValue = input.value;
    if (p.endsWith("/widget-dismiss")) msg.metadata.widgetDismissed = true;
    if (p.endsWith("/secret")) msg.metadata.secretProvided = true;
    if (p.endsWith("/user-form")) msg.metadata.cardState = "submitted";
    event();
    respond(res, { accepted: true, message: msg, runId: null });
    return;
  }
  if (p === "/api/v0/time-zone") {
    respond(res, {
      timeZone: input.overrideTimeZone ?? "Europe/Berlin",
      overrideTimeZone: input.overrideTimeZone ?? null,
      detectedTimeZone: "Europe/Berlin",
    });
    return;
  }
  if (p === "/api/v0/plugins/custom-mcp" && m === "POST") {
    const id = randomUUID();
    plugins.push({
      id,
      pluginKey: id,
      name: input.name,
      description: "Eigener MCP",
      status: "installed",
      connections: [
        {
          id,
          pluginKey: id,
          connectorKey: id,
          name: input.name,
          alias: "",
          transport: input.command ? "stdio" : "http",
          auth: input.auth,
          status: "disconnected",
          configured: true,
          tools: [],
          statusMessage: null,
          authorizationUrl: null,
        },
      ],
    });
    respond(res, { id }, 201);
    return;
  }
  if (p === "/api/v0/plugin-skills" && m === "POST") {
    const id = randomUUID();
    skills.push({ ...input, id, files: {} });
    respond(res, { id }, 201);
    return;
  }
  if (p.startsWith("/api/v0/plugin-skills/") && m === "DELETE") {
    skills = skills.filter((s) => s.id !== p.split("/")[4]);
    respond(res, {});
    return;
  }
  if (p.endsWith("/configuration")) {
    respond(res, {
      fields: [],
      values: {},
      configuredSecrets: [],
      manualCallbackSupported: false,
    });
    return;
  }
  if (p.startsWith("/api/v0/plugin-connections/") && p.endsWith("/connect")) {
    const c = plugins
      .flatMap((p) => p.connections)
      .find((c) => c.id === p.split("/")[4]);
    if (c) c.status = "ready";
    respond(res, {});
    return;
  }
  if (p.startsWith("/api/v0/channel-messages/") && p.endsWith("/context")) {
    const target = snapshot.latestMessages.find(
      (m) => m.id === p.split("/")[4],
    );
    respond(res, {
      channelId: target.channelId,
      targetMessageId: target.id,
      messages: snapshot.latestMessages.filter(
        (m) => m.channelId === target.channelId,
      ),
      threadContext: [],
      hasMoreBefore: false,
      hasMoreAfter: false,
      beforeSequence: target.sequence,
      afterSequence: String(counter),
      revision: String(counter),
    });
    return;
  }
  if (p === "/api/v0/plugins") {
    respond(res, {
      catalog: [],
      installs: plugins,
      botCount: snapshot.bots.length,
      activity: [],
    });
    return;
  }
  if (p === "/api/v0/plugin-management") {
    respond(res, { sources: [], drafts: [], skills });
    return;
  }
  if (p === "/api/v0/private-vault" && m === "GET") {
    respond(res, { entries: [] });
    return;
  }
  if (p === "/api/v0/server-settings/web-providers") {
    if (m === "PATCH")
      for (const tool of ["search", "fetch"])
        if (input[tool]) {
          if ("selected" in input[tool])
            webSettings[tool].selected = input[tool].selected;
          for (const [id, value] of Object.entries(input[tool].providers || {}))
            webSettings[tool].providers[id] = {
              secretSaved: !!value.apiKey,
              ready: !!value.apiKey,
              check: null,
            };
        }
    respond(res, webSettings);
    return;
  }
  if (p === "/api/v0/server-settings/web-providers/check") {
    webSettings[input.tool].providers[input.provider].check = {
      status: "passed",
      message: "Test erfolgreich",
      checkedAt: now(),
    };
    respond(res, webSettings);
    return;
  }
  if (p === "/api/v0/model-control") {
    respond(res, {
      providers: [
        {
          id: "fixture",
          name: "Testanbieter",
          connected: true,
          authMethods: [],
          modelCount: 2,
        },
        {
          id: "anthropic",
          name: "Anthropic",
          connected: false,
          authMethods: [{ type: "api_key", label: "API-Schlüssel" }],
          modelCount: 0,
        },
      ],
      models: ["fixture-model", "fixture-backup"].map((id) => ({
        providerId: "fixture",
        modelId: id,
        name: id,
        recent: true,
        input: ["text", "image"],
        reasoningLevels: ["off", "medium", "high"],
        defaultReasoningLevel: "medium",
        check: {
          status: "ready",
          message: "Modellanfrage erfolgreich.",
          checkedAt: now(),
        },
      })),
      fallbacks: modelFallbacks,
      checking: false,
      checkError: null,
    });
    return;
  }
  if (p === "/api/v0/model-control/probe") {
    respond(res, {
      status: "ready",
      message: "Modellanfrage erfolgreich.",
      checkedAt: now(),
    });
    return;
  }
  if (p === "/api/v0/model-control/fallbacks") {
    modelFallbacks = input.fallbacks;
    respond(res, { fallbacks: modelFallbacks });
    return;
  }
  if (p === "/api/v0/server-settings") {
    respond(res, {
      inference: {
        providerId: "fixture",
        modelId: "fixture-model",
        reasoning: "medium",
      },
      providers: [
        {
          id: "fixture",
          name: "Testanbieter",
          authMethods: [],
          connected: true,
          modelCount: 1,
        },
      ],
      modelProviderId: "fixture",
      models: [
        {
          providerId: "fixture",
          modelId: "fixture-model",
          name: "Testmodell",
          reasoning: true,
          reasoningLevels: ["off", "medium", "high"],
          defaultReasoningLevel: "medium",
        },
      ],
    });
    return;
  }
  if (p === "/api/v0/server-settings/inference") {
    respond(res, input);
    return;
  }
  if (p === "/api/v0/server-settings/inference/test") {
    respond(res, {
      ok: true,
      latencyMs: 42,
      providerId: "fixture",
      modelId: "fixture-model",
    });
    return;
  }
  if (p === "/api/v0/server-settings/transcription") {
    respond(res, {
      enabled: true,
      provider: "deepgram",
      baseUrl: "https://api.eu.deepgram.com",
      model: "nova-3",
      language: "de",
      hasApiKey: true,
      configured: true,
      ...input,
    });
    return;
  }
  if (p.endsWith("/screen")) {
    respond(res, status());
    return;
  }
  if (p.endsWith("/screen/takeover")) {
    control = input.active
      ? { id: input.controlId, generation: (control?.generation ?? 0) + 1 }
      : null;
    respond(res, status());
    return;
  }
  if (p.endsWith("/screen/vnc")) {
    respond(res, {
      path: `ws://127.0.0.1:${port}/vnc`,
      protocols: ["binary"],
      password: "fixture",
    });
    return;
  }
  if (p.endsWith("/screen/clipboard")) {
    respond(res, { text: input.text ?? "Testtext" });
    return;
  }
  if (p.endsWith("/stop") || p.endsWith("/cancel")) {
    snapshot.activeRuns = [];
    event();
    respond(res, { hadActiveRun: true });
    return;
  }
  respond(
    res,
    { error: { message: `Unimplemented fixture route ${m} ${p}` } },
    404,
  );
});

const wss = new WebSocketServer({ server, path: "/vnc" });
function desktopFrame(color = 45) {
  const frame = Buffer.alloc(16 + 320 * 200 * 4);
  frame.writeUInt16BE(1, 2);
  frame.writeUInt16BE(320, 8);
  frame.writeUInt16BE(200, 10);
  for (let y = 0; y < 200; y++)
    for (let x = 0; x < 320; x++) {
      const i = 16 + (y * 320 + x) * 4;
      frame[i] = color;
      frame[i + 1] = x > 30 && x < 290 && y > 40 && y < 160 ? 150 : 30;
      frame[i + 2] = 25;
    }
  return frame;
}
wss.on("connection", (ws) => {
  let step = 0,
    sentFrame = false;
  ws.send(Buffer.from("RFB 003.008\n"));
  ws.on("message", (raw) => {
    const b = Buffer.from(raw);
    if (step === 0) {
      ws.send(Buffer.from([1, 1]));
      step = 1;
    } else if (step === 1) {
      ws.send(Buffer.from([0, 0, 0, 0]));
      step = 2;
    } else if (step === 2) {
      const name = Buffer.from("OpenTeam-Testcomputer"),
        header = Buffer.alloc(24);
      header.writeUInt16BE(320, 0);
      header.writeUInt16BE(200, 2);
      header[4] = 32;
      header[5] = 24;
      header[7] = 1;
      header.writeUInt16BE(255, 8);
      header.writeUInt16BE(255, 10);
      header.writeUInt16BE(255, 12);
      header[14] = 16;
      header[15] = 8;
      header.writeUInt32BE(name.length, 20);
      ws.send(Buffer.concat([header, name]));
      step = 3;
    } else if (b[0] === 3 && !sentFrame) {
      sentFrame = true;
      ws.send(desktopFrame());
    } else if (step === 3 && [4, 5, 6].includes(b[0])) {
      vncInputs.push({ type: b[0] });
    }
  });
});
server.listen(port, "127.0.0.1", () =>
  console.log(`OpenTeam protocol fixture listening on 127.0.0.1:${port}`),
);
