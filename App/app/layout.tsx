import type { Metadata } from "next";
import { Fraunces, Source_Sans_3, IBM_Plex_Mono } from "next/font/google";
import { connection } from "next/server";
import "./globals.css";

const display = Fraunces({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const body = Source_Sans_3({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const mono = IBM_Plex_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  title: "Pasele — Pásale. Cara solo si importa.",
  description:
    "Acceso a casilleros y entregas con pago CoDi; confirmación facial solo cuando el contenido lo requiere.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Render dinámico: el nonce de la CSP cambia en cada petición.
  await connection();
  return (
    <html
      lang="es-MX"
      className={`${display.variable} ${body.variable} ${mono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
