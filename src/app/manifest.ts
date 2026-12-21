import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "NEXORA AI",
    short_name: "NEXORA",
    description: "استوديو الذكاء الاصطناعي لإنشاء التطبيقات والألعاب.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#080a10",
    theme_color: "#080a10",
    lang: "ar",
    dir: "rtl",
    categories: ["productivity", "developer"],
    icons: [
      { src: "/nexora-icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/nexora-icon.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" }
    ]
  };
}
