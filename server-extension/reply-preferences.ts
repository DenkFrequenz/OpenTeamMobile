import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { taskProgressBaseInstructions } from "@openteam/contracts/task-progress";

/** Keep extensions in the stable prefix used by OpenTeam's before_agent_start hook. */
export function extendRuntimeInstructions(instructions: string, extension: string): string {
  const base = taskProgressBaseInstructions(instructions);
  return base + "\n\n" + extension + instructions.slice(base.length);
}

export type ReplyPreferencesView = { language: "de" | "en"; revision: number };
export class ReplyPreferencesError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}
/** Personal server preference, read for each new turn, including greetings and routines. */
export class ReplyPreferences {
  constructor(private readonly file: string) {}
  read(): ReplyPreferencesView {
    let value: unknown;
    try { value = JSON.parse(readFileSync(this.file,"utf8")); }
    catch(error) {
      if((error as NodeJS.ErrnoException).code === "ENOENT")return {language:"de",revision:0};
      throw new ReplyPreferencesError(503,"Die Spracheinstellung konnte nicht gelesen werden.");
    }
    const data=value as ReplyPreferencesView;
    if(!data || !["de","en"].includes(data.language) || !Number.isSafeInteger(data.revision) || data.revision<0)
      throw new ReplyPreferencesError(503,"Die gespeicherte Spracheinstellung ist ungültig.");
    return {language:data.language,revision:data.revision};
  }
  save(input: unknown): ReplyPreferencesView {
    const body=input as {language?:unknown;expectedRevision?:unknown} | null;
    if(!body || !["de","en"].includes(body.language as string))
      throw new ReplyPreferencesError(400,"Bitte Deutsch oder Englisch auswählen.");
    const old=this.read();
    if(body.expectedRevision !== old.revision)
      throw new ReplyPreferencesError(409,"Die Sprache wurde bereits geändert. Bitte neu laden.");
    if(body.language===old.language)return old;
    const next={language:body.language as "de"|"en",revision:old.revision+1};
    mkdirSync(dirname(this.file),{recursive:true,mode:0o700});
    const temporary=this.file+".tmp";
    writeFileSync(temporary,JSON.stringify(next)+"\n",{mode:0o600});
    renameSync(temporary,this.file);
    return next;
  }
  instructions() {
    const language=this.read().language === "de" ? "German (Deutsch)" : "English";
    return `\n\n## User's selected reply language\nThe user selected ${language} in their OpenTeam settings. Use ${language} for all user-facing replies, first greetings, progress updates, explanations, summaries and scheduled routine results. This preference also applies when existing conversation history, role descriptions, imported skills or default greeting instructions use a different language. Do not silently switch language based on those texts. Preserve proper names, identifiers and code. When the user explicitly requests a translation or an artifact in another language, produce that requested artifact while keeping your surrounding explanation in ${language}.\n`;
  }
}
