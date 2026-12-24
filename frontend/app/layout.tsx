import type { Metadata, Viewport } from "next";
import { Lexend, Source_Sans_3 } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { SessionNav } from "@/components/nav/session-nav";
import { SiteFooter } from "@/components/nav/site-footer";
import { IS_TRIAL } from "@/lib/server/site";
import "./globals.css";

const sourceSans = Source_Sans_3({ variable: "--font-sans", subsets: ["latin"] });

/** Títulos y horas: ver `titulo` en globals.css. */
const lexend = Lexend({ variable: "--font-heading", weight: "600", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Reservanza",
  description:
    "Mira las horas libres y aparta la tuya, sin llamar ni crear cuenta. ¿Tienes un negocio? Empieza gratis.",
  // Los negocios de la prueba no son reales: que no salgan en Google.
  robots: IS_TRIAL ? { index: false, follow: false } : undefined,
};

export const viewport: Viewport = { themeColor: "#1B35C7" };

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      className={`${sourceSans.variable} ${lexend.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <SessionNav />
        <main className="flex-1">{children}</main>
        <SiteFooter />
        {/* Por debajo de los paneles (z-50): si no, el aviso tapa sus botones. */}
        <Toaster
          position="bottom-center"
          visibleToasts={1}
          mobileOffset={{ bottom: 84 }}
          style={{ zIndex: 45 }}
        />
      </body>
    </html>
  );
}
