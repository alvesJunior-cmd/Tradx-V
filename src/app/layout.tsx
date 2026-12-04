import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { THEME_BOOT } from "@/lib/theme-boot";
import { SITE_URL } from "@/lib/site";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "TRADX VAELOR — Diário de trading com IA", template: "%s · TRADX VAELOR" },
  description:
    "Regista operações por voz, mede a tua disciplina com o Vaelor Score e protege a tua conta de prop firm. Em português, com pagamentos locais.",
  applicationName: "TRADX VAELOR",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg?v=3", apple: "/icon.svg?v=3" },
  appleWebApp: { capable: true, title: "Vaelor", statusBarStyle: "black-translucent" },
  openGraph: {
    type: "website",
    locale: "pt_PT",
    siteName: "TRADX VAELOR",
    title: "TRADX VAELOR — Diário de trading com IA",
    description: "Regista operações por voz, mede a tua disciplina com o Vaelor Score e protege a tua conta de prop firm.",
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // data-theme é definido pelo script antes da hidratação: o aviso de diferença é esperado
    <html lang="pt-PT" data-theme="dark" className={`${GeistSans.variable} ${GeistMono.variable}`} suppressHydrationWarning>
      <head>
        {/* aplica o tema (escuro/claro) antes da primeira pintura, sem piscar */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body className="min-h-dvh bg-base">{children}</body>
    </html>
  );
}
