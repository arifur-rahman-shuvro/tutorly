export const dynamic = "force-static";

export function GET() {
  const manifest = {
    name: "Tutorly",
    short_name: "Tutorly",
    description: "Your teaching, simplified.",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f4ee",
    theme_color: "#145e58",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
  return new Response(JSON.stringify(manifest), { headers: { "content-type": "application/manifest+json" } });
}
