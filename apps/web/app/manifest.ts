import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Tafeito",
    short_name: "Tafeito",
    description: "Conectando pessoas a bons profissionais.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f7f9f8",
    theme_color: "#0d5d60",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
