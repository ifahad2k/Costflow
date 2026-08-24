import type { Metadata } from "next";
import AccountingApp from "./AccountingApp";

export const metadata: Metadata = {
  title: "CostFlow — Job Order Costing",
  description: "A clear, modern workspace for job costs, overhead, and manufacturing reports.",
};

export default function Home() {
  return <AccountingApp />;
}
