import { describe, it, expect } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  ReplyPreferences,
  extendRuntimeInstructions,
} from "../server-extension/reply-preferences";
import {
  taskProgressBaseInstructions,
  renderTaskProgressContext,
  replaceTaskProgressContext,
} from "@openteam/contracts/task-progress";

describe("persistent reply language", () => {
  it("retains the selected language when OpenTeam rebuilds its prompt and advances task progress", () => {
    const original =
      "Official agent instructions\n\n" +
      renderTaskProgressContext({ step: 1 });
    const instructions = extendRuntimeInstructions(
      original,
      "Reply in English.",
    );
    expect(taskProgressBaseInstructions(instructions)).toBe(
      "Official agent instructions\n\nReply in English.",
    );
    const advanced = replaceTaskProgressContext(instructions, { step: 2 });
    expect(taskProgressBaseInstructions(advanced)).toBe(
      taskProgressBaseInstructions(instructions),
    );
    expect(advanced).toContain('"step":2');
    expect(advanced).not.toContain('"step":1');
  });
  it("defaults to German and carries the saved choice into greetings and routines after restart", () => {
    const dir = mkdtempSync(join(tmpdir(), "reply-language-"));
    try {
      const path = join(dir, "settings.json"),
        prefs = new ReplyPreferences(path);
      expect(prefs.read()).toEqual({ language: "de", revision: 0 });
      expect(prefs.instructions()).toContain("German (Deutsch)");
      prefs.save({ language: "en", expectedRevision: 0 });
      const restarted = new ReplyPreferences(path);
      expect(restarted.read()).toEqual({ language: "en", revision: 1 });
      expect(restarted.instructions()).toContain("Use English");
      expect(restarted.instructions()).toContain("first greetings");
      expect(restarted.instructions()).toContain("scheduled routine results");
      expect(() =>
        restarted.save({ language: "de", expectedRevision: 0 }),
      ).toThrow("bereits geändert");
      expect(() =>
        restarted.save({ language: "fr", expectedRevision: 1 }),
      ).toThrow("Deutsch oder Englisch");
      expect(restarted.read().language).toBe("en");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  it("reports corrupt data instead of silently changing the selected language", () => {
    const dir = mkdtempSync(join(tmpdir(), "reply-language-"));
    try {
      const file = join(dir, "settings.json");
      writeFileSync(file, '{"language":"fr","revision":1}');
      expect(() => new ReplyPreferences(file).instructions()).toThrow(
        "ungültig",
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
