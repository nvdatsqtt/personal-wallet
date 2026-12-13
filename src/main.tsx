import React from "react";
import ReactDOM from "react-dom/client";
import App from "./app";
import "./styles/tokens.css";
import "./styles/app.css";

const mountNode = document.getElementById("root") ?? document.getElementById("app");
if (mountNode) {
  ReactDOM.createRoot(mountNode).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}
