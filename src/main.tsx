import { t } from "./locale";
import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import "./design.css";
import "./themes.css";
document.addEventListener("visibilitychange", () => {
  document.documentElement.dataset.paused = String(document.hidden);
});
class ErrorBoundary extends React.Component<
  React.PropsWithChildren,
  {
    failed: boolean;
  }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <main className="app-loading">
        <h1>{t("Die Ansicht wurde unterbrochen")}</h1>
        <p>
          {t(
            "\u00D6ffne die App erneut. Gespeicherte Nachrichten und Entw\u00FCrfe bleiben erhalten.",
          )}
        </p>
        <button className="button primary" onClick={() => location.reload()}>
          {t("App erneut \u00F6ffnen")}
        </button>
      </main>
    ) : (
      this.props.children
    );
  }
}
createRoot(document.getElementById("root")!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);
import "./layout.css";
