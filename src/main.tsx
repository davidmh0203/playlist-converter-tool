
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { AuthorizeCallback } from "./pages/AuthorizeCallback.tsx";

const isOAuthCallback = window.location.pathname === "/authorize";

createRoot(document.getElementById("root")!).render(
  isOAuthCallback ? <AuthorizeCallback /> : <App />
);
  
