import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import AccountingApp from "../app/AccountingApp";
import "../app/globals.css";
import { firebaseDataProvider } from "../lib/firebaseDataProvider";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AccountingApp provider={firebaseDataProvider} />
  </StrictMode>,
);
