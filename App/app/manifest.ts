import type { MetadataRoute } from "next";

/** PWA del quiosco: se instala en el celular que va pegado a la caja. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Pasele · Quiosco",
    short_name: "Pasele",
    description: "Paga con CoDi y la caja se abre.",
    start_url: "/kiosko",
    scope: "/kiosko",
    display: "standalone",
    orientation: "portrait",
    background_color: "#1c1712",
    theme_color: "#1c1712",
    lang: "es-MX",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
