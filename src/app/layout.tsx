import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/space-grotesk";
import "./globals.css";
import "./workspace.css";

export const metadata: Metadata = {
  title: "Ruwang Inventory — Workspace persediaan",
  description: "Demo interaktif persediaan toko, gudang, dan supplier.",
  applicationName: "Ruwang Inventory",
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
