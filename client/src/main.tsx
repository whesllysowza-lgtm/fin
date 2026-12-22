import { Capacitor } from "@capacitor/core";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import "./aurora.css";
import {applyPresentationTheme, readDevicePalette} from "./lib/presentationTheme";

if (Capacitor.isNativePlatform()) document.documentElement.classList.add("android-native");
applyPresentationTheme(document.documentElement, readDevicePalette(localStorage));
createRoot(document.getElementById("root")!).render(<App />);

if (!Capacitor.isNativePlatform() && "serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).then((registration) => {
      const checkForUpdate = () => { void registration.update().catch(() => {}); };
      checkForUpdate();
      window.setInterval(checkForUpdate, 15 * 60 * 1000);
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") checkForUpdate();
      });

      // A atualização aguarda o fechamento das abas para não interromper edições.
    }).catch((error) => {
      console.warn("[PWA] Não foi possível registrar a atualização automática:", error);
    });

  });
}
