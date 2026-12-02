import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "TRADX VAELOR — Diário de trading com IA", template: "%s · TRADX VAELOR" },
  description:
    "Regista operações por voz, mede a tua disciplina com o Vaelor Score e protege a tua conta de prop firm. Em português, com pagamentos locais.",
  applicationName: "TRADX VAELOR",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg?v=3", apple: "/icon.svg?v=3" },
  appleWebApp: { capable: true, title: "Vaelor", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-PT" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="min-h-dvh bg-base">{children}</body>
    </html>
  );
}
