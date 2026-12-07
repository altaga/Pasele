import { TabBar } from "@/components/tab-bar";

/** Páginas con navegación inferior. El quiosco y el cobro usan la misma cabecera, sin pestañas. */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <TabBar />
    </>
  );
}
