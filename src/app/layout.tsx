import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Tutorly", template: "%s · Tutorly" },
  description: "Tutorly: your teaching, simplified.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/brand/favicon/favicon-v2.svg", type: "image/svg+xml" }, { url: "/brand/favicon/favicon-32-v2.png", sizes: "32x32", type: "image/png" }],
    apple: [{ url: "/brand/favicon/apple-touch-icon-v2.png", sizes: "180x180" }],
  },
  applicationName: "Tutorly",
  appleWebApp: { capable: true, title: "Tutorly", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F3F4FB" },
    { media: "(prefers-color-scheme: dark)", color: "#101C2C" },
  ],
};

// Runs before paint so the chosen theme never flashes.
const themeScript = `try{var t=localStorage.getItem('theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
