import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("http://localhost:3000"),
  title: "CostFlow — Job Order Costing",
  description: "Track materials, labor, overhead, job costs, and cost of goods manufactured with clarity.",
  applicationName: "CostFlow",
  openGraph: {
    title: "CostFlow — Job Order Costing",
    description: "Job order costing, made clear.",
    type: "website",
    images: [{ url: "/og.png", width: 1672, height: 941, alt: "CostFlow — Job order costing, made clear." }],
  },
  twitter: {
    card: "summary_large_image",
    title: "CostFlow — Job Order Costing",
    description: "Job order costing, made clear.",
    images: ["/og.png"],
  },
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
