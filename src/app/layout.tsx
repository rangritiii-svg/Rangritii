import type { Metadata, Viewport } from "next";
import "@fontsource/rozha-one/400.css";
import "@fontsource/hind/400.css";
import "@fontsource/hind/500.css";
import "@fontsource/hind/600.css";
import "@fontsource/hind/700.css";
import { InstallAppPrompt } from "@/components/InstallAppPrompt";
import { SavedArtistsProvider } from "@/components/SavedArtistsProvider";
import { ServiceWorkerRegistrar } from "@/components/ServiceWorkerRegistrar";
import { UpdatePrompt } from "@/components/UpdatePrompt";
import { SITE } from "@/lib/config";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: {
    default: `${SITE.name} — Book Mehandi Artists Near You`,
    template: `%s — ${SITE.name}`,
  },
  description: SITE.description,
  applicationName: SITE.name,
  manifest: "/manifest.webmanifest",
  icons: {
    apple: "/icons/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    title: SITE.name,
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: "#8b1e3f",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Inside the Android app (or an installed app), mark the page before it paints so the
            app-only styles in globals.css apply without a flash of the website footer. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(/RangritiiApp/i.test(navigator.userAgent)||matchMedia("(display-mode: standalone)").matches)document.documentElement.classList.add("in-app")}catch(e){}`,
          }}
        />
      </head>
      <body>
        <SavedArtistsProvider>{children}</SavedArtistsProvider>
        <InstallAppPrompt />
        <ServiceWorkerRegistrar />
        <UpdatePrompt />
      </body>
    </html>
  );
}
