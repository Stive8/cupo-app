import type { Metadata, Viewport } from "next";
import { Asap, Londrina_Solid } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { SessionNav } from "@/components/nav/session-nav";
import { SiteFooter } from "@/components/nav/site-footer";
import { IS_TRIAL } from "@/lib/server/site";
import "./globals.css";

const asap = Asap({ variable: "--font-sans", subsets: ["latin"] });

/** Sale de los letreros pintados a mano de las calles. Un solo grosor: ver `letrero` en globals.css. */
const londrinaSolid = Londrina_Solid({
  variable: "--font-heading",
  weight: "400",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Cupo",
  description:
    "Mira dónde hay cupo y aparta tu hora, sin llamar ni crear cuenta. ¿Tienes un negocio? Empieza gratis.",
  // Los negocios de la prueba no son reales: que no salgan en Google.
  robots: IS_TRIAL ? { index: false, follow: false } : undefined,
};

export const viewport: Viewport = { themeColor: "#FFC629" };

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      className={`${asap.variable} ${londrinaSolid.variable} h-full antialiased`}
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
