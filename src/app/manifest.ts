import type { MetadataRoute } from "next";

// Permite instalar o app (Tela de Início). No iPhone, notificações só funcionam com o app instalado.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Garmin Coach",
    short_name: "Coach",
    description: "Treinador com IA que lê seus dados da Garmin e do Apple Health",
    start_url: "/",
    display: "standalone",
    background_color: "#09090b",
    theme_color: "#09090b",
    lang: "pt-BR",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
