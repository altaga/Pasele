import type { Metadata, Viewport } from "next";
import { Schibsted_Grotesk, IBM_Plex_Mono } from "next/font/google";
import { connection } from "next/server";
import { NavHistory } from "@/components/ui/back-link";
import "./globals.css";

const body = Schibsted_Grotesk({ variable: "--font-body", subsets: ["latin"] });

const mono = IBM_Plex_Mono({ variable: "--font-code", subsets: ["latin"], weight: ["400", "500"] });

export const metadata: Metadata = {
  title: "Pasele — Pásale. Cara solo si importa.",
  description:
    "Cajas y entregas con pago CoDi; confirmación facial solo cuando el contenido lo requiere.",
};

export const viewport: Viewport = { viewportFit: "cover", themeColor: "#14c2c3" };

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Render dinámico: el nonce de la CSP cambia en cada petición.
  await connection();
  return (
    <html lang="es-MX" className={`${body.variable} ${mono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <NavHistory />
        {children}
      </body>
    </html>
  );
}
