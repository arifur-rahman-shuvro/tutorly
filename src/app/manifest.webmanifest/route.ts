export const dynamic = "force-static";

export function GET() {
  const manifest = {
    name: "Tutorly",
    short_name: "Tutorly",
    description: "Your teaching, simplified.",
    start_url: "/",
    display: "standalone",
    background_color: "#101C2C",
    theme_color: "#4338E8",
    icons: [
      { src: "/brand/favicon/favicon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  return new Response(JSON.stringify(manifest), { headers: { "content-type": "application/manifest+json" } });
}
