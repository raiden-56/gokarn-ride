import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Gokarna Ride — Scooter rental in Gokarna",
    short_name: "Gokarna Ride",
    description: "Rent a scooter in Gokarna: instant transparent quotes, shop pickup or hotel delivery, booking tracking and local ride guides.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#F6F3EB",
    theme_color: "#176B59",
    lang: "en-IN",
    categories: ["travel", "lifestyle"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Rent a scooter", short_name: "Rent", url: "/scooters", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Track my booking", short_name: "My booking", url: "/my-booking", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Explore Gokarna", short_name: "Explore", url: "/explore", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
