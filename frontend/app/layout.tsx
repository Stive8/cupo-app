import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Bricolage_Grotesque, Geist_Mono } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { SessionNav } from "@/components/nav/session-nav";
import { SiteFooter } from "@/components/nav/site-footer";
import { IS_TRIAL } from "@/lib/server/site";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
});

const bricolageGrotesque = Bricolage_Grotesque({
  variable: "--font-heading",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Cupo",
  description: "Reserva canchas y barberías en Colombia, sin llamar ni crear cuenta",
  // Los negocios de la prueba no son reales: que no salgan en Google.
  robots: IS_TRIAL ? { index: false, follow: false } : undefined,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      className={`${plusJakartaSans.variable} ${bricolageGrotesque.variable} ${geistMono.variable} h-full antialiased`}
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
