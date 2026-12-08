declare const __APP_VERSION__: string;
export const appVersion =
  typeof __APP_VERSION__ === "undefined" ? "Entwicklung" : __APP_VERSION__;
