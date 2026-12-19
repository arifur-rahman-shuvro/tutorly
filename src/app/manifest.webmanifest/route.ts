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
      { src: "/brand/favicon/favicon-v2.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/brand/pwa/icon-192-v2.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/brand/pwa/icon-512-v2.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/brand/pwa/icon-maskable-512-v2.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  return new Response(JSON.stringify(manifest), { headers: { "content-type": "application/manifest+json", "cache-control": "no-cache" } });
}
