import type { Metadata } from "next";
import "./globals.css";
import PwaInstall from "../components/pwa-install";

export const metadata: Metadata = {
  title: "NEXORA AI — AI App Studio",
  description: "حوّل فكرتك إلى نموذج تطبيق ويب قابل للمعاينة والتنزيل.",
  applicationName: "NEXORA AI",
  appleWebApp: { capable: true, title: "NEXORA AI", statusBarStyle: "black-translucent" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl">
      <body>{children}<PwaInstall /></body>
    </html>
  );
}
