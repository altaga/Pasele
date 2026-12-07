import { SiteBanner } from "@/components/site-banner";
import { SiteHeader } from "@/components/site-header";

/** Páginas públicas con cabecera. El quiosco (`/kiosko`) usa su propia pantalla completa. */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteBanner />
      <SiteHeader />
      <main className="flex-1">{children}</main>
    </>
  );
}
