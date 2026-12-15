import type { MetadataRoute } from "next";

/** Makes the site installable as an app (home screen / desktop icon, opens in its own window) */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "The Accidental PhDs",
    short_name: "Accidental PhDs",
    description: "The Accidental PhDs podcast: episodes, guest applications, chat with the hosts and the recording room.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#0a0a0f",
    theme_color: "#0a0a0f",
    categories: ["podcasts", "education"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
    ],
    shortcuts: [
      { name: "Admin", url: "/admin", description: "Applications, chat and recordings (hosts)" },
      { name: "My profile", url: "/account", description: "Your application and chat with the hosts" }
    ]
  };
}
