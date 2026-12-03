import React from "react";
import ReactDOM from "react-dom/client";
import App from "./app/App";
import { installMockApi } from "./services/mockApi";
import "./design-system/index.css";

installMockApi();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
