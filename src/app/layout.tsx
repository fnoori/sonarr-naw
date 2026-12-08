import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "Sonarr", template: "%s · Sonarr" },
  description: "A modern, mobile-friendly frontend for Sonarr.",
  // Opened from the Home Screen, iOS runs the app full screen with content drawn under
  // a transparent status bar. Safe areas are handled with env(safe-area-inset-*).
  appleWebApp: { capable: true, title: "Sonarr", statusBarStyle: "black-translucent" },
  // Stop iOS from turning sizes, dates, and IDs into phone or calendar links.
  formatDetection: { telephone: false, date: false, address: false, email: false },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f7f8" },
    { media: "(prefers-color-scheme: dark)", color: "#09090b" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        {/* Apply the remembered sidebar state before first paint to avoid a jump. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem("sonarr-naw:sidebar")==="collapsed")document.documentElement.dataset.sidebar="collapsed"}catch(e){}`,
          }}
        />
        {/* iOS Home Screen app: flag a viewport that stops short of the screen bottom (see globals.css). */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(navigator.standalone){var f=function(){var w=innerWidth,h=innerHeight,s=w<h?Math.max(screen.width,screen.height):Math.min(screen.width,screen.height),r=document.documentElement;if(s-h>=16){r.dataset.shortViewport="";r.style.setProperty("--viewport-gap",s-h+"px")}else{delete r.dataset.shortViewport;r.style.removeProperty("--viewport-gap")}};f();addEventListener("resize",f);addEventListener("orientationchange",f)}}catch(e){}`,
          }}
        />
      </head>
      <body className="flex min-h-full flex-col font-sans">
        {children}
        {/* Phones: top bars scroll away, so keep the status bar area legible. */}
        <div aria-hidden className="status-bar-scrim pointer-events-none fixed inset-x-0 top-0 z-40 h-[env(safe-area-inset-top)] md:hidden" />
      </body>
    </html>
  );
}
