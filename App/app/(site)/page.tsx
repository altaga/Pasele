import { BoxList } from "@/components/box-list";
import { HowItWorks } from "@/components/how-it-works";
import { DesktopBoxSimulator } from "@/components/simulator/desktop-only";
import { BoxArt } from "@/components/ui/art";
import { Hero, HeroText, Page, SectionTitle } from "@/components/ui/shell";

export const dynamic = "force-dynamic";

export default function HomePage() {
  return (
    <>
      <Hero>
        <HeroText title="Paga y pásale" art={<BoxArt open />}>
          Abre cajas y recibe pedidos pagando con CoDi.
        </HeroText>
      </Hero>
      <Page className="pb-28" wide>
        <div className="grid gap-8 lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)] lg:items-start">
          <div className="lg:col-start-1">
            <SectionTitle>¿Qué quieres hacer?</SectionTitle>
            <BoxList delivery />
          </div>
          <div className="hidden lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:sticky lg:top-4 lg:block">
            <DesktopBoxSimulator />
          </div>
          <div className="lg:col-start-1">
            <SectionTitle>Cómo funciona</SectionTitle>
            <HowItWorks />
            <p className="mt-6 text-xs leading-relaxed text-muted">
              Hackatón México 2026. Cobros CoDi vía API Pey. No es un producto bancario oficial.
            </p>
          </div>
        </div>
      </Page>
    </>
  );
}
