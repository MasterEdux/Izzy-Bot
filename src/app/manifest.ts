import type { MetadataRoute } from "next";

/**
 * Web app manifest. Lets the site be installed to the Home Screen —
 * required on iPhone/iPad, where Web Push only works for installed
 * web apps (iOS 16.4+).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Izzy Bot",
    short_name: "Izzy Bot",
    description: "CRM de WhatsApp",
    start_url: "/inbox",
    scope: "/",
    display: "standalone",
    background_color: "#020617",
    theme_color: "#7c3aed",
    icons: [
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
      { src: "/icon", sizes: "32x32", type: "image/png" },
    ],
  };
}
