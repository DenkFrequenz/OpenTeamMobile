import type { CapacitorConfig } from "@capacitor/cli";
const config: CapacitorConfig = {
  appId: "de.openteam.mobile.publicapp",
  appName: "Open Team Mobile",
  webDir: "dist",
  android: { allowMixedContent: false, backgroundColor: "#101117" },
  server: { androidScheme: "https" },
  plugins: { SystemBars: { insetsHandling: "css", style: "DARK", initialViewportFitValueHint: "cover" } },
};
export default config;
