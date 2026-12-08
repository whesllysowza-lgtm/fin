import { Capacitor } from "@capacitor/core";
import { createRoot } from "react-dom/client";
import App from "./App";
import {prepareFinanceStorage} from "./lib/nativeFinanceStorage";
import "./index.css";
import "./aurora.css";

if (Capacitor.isNativePlatform()) document.documentElement.classList.add("android-native");
const root=createRoot(document.getElementById("root")!);
async function start(){
 try{await prepareFinanceStorage();root.render(<App/>);}
 catch{root.render(<main className="auth-screen violet-auth"><section className="auth-card"><h1>Armazenamento protegido indisponível</h1><p>Não foi possível conferir ou migrar os registros locais. Nenhum dado deve ser apagado. Confira o espaço disponível e tente abrir o aplicativo novamente. Se o erro persistir, solicite suporte antes de desinstalar ou limpar os dados.</p><button type="button" className="premium-passkey-button" onClick={()=>window.location.reload()}>Tentar novamente</button></section></main>);}
}
void start();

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
