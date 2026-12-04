import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { AuthProvider } from "./auth";
import "./styles.css";
import { registerSW } from "./push";
import { startTheme } from "./theme";

startTheme();


createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </StrictMode>,
);

// riceve le notifiche anche ad app chiusa
void registerSW();
