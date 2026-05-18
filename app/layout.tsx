import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const inter = localFont({
  src: [
    { path: "../public/fonts/inter-400.ttf", weight: "400", style: "normal" },
    { path: "../public/fonts/inter-500.ttf", weight: "500", style: "normal" },
    { path: "../public/fonts/inter-600.ttf", weight: "600", style: "normal" },
    { path: "../public/fonts/inter-700.ttf", weight: "700", style: "normal" },
    { path: "../public/fonts/inter-800.ttf", weight: "800", style: "normal" },
    { path: "../public/fonts/inter-900.ttf", weight: "900", style: "normal" },
  ],
  variable: "--font-inter-var",
  display: "swap",
});

const spaceGrotesk = localFont({
  src: [
    { path: "../public/fonts/space-grotesk-400.ttf", weight: "400", style: "normal" },
    { path: "../public/fonts/space-grotesk-500.ttf", weight: "500", style: "normal" },
    { path: "../public/fonts/space-grotesk-600.ttf", weight: "600", style: "normal" },
    { path: "../public/fonts/space-grotesk-700.ttf", weight: "700", style: "normal" },
  ],
  variable: "--font-space-grotesk-var",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Mi Club — Plataforma Deportiva",
  description: "Plataforma digital para la gestión de clubes deportivos",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="h-full">
      <body className={`${inter.variable} ${spaceGrotesk.variable} h-full bg-surface text-on-surface antialiased`} style={{ fontFamily: "var(--font-inter-var, 'Inter'), sans-serif" }}>
        {children}
      </body>
    </html>
  );
}
