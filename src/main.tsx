import { createRoot } from "react-dom/client";
import { Atlas } from "./components/Atlas";
import "./style.css";
createRoot(document.getElementById("root")!).render(<Atlas />);
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL, updateViaCache: "none" }).then((registration) => registration.update()).catch(() => {});
  });
}
