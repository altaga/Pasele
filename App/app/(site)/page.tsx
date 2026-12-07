import { BoxList } from "@/components/box-list";
import { HowItWorks } from "@/components/how-it-works";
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
      <Page className="pb-28">
        <SectionTitle>¿Qué quieres hacer?</SectionTitle>
        <BoxList delivery />
        <div className="mt-8">
          <SectionTitle>Cómo funciona</SectionTitle>
          <HowItWorks />
        </div>
        <p className="mt-6 text-xs leading-relaxed text-muted">
          Hackatón México 2026. Cobros CoDi vía API Pey. No es un producto bancario oficial.
        </p>
      </Page>
    </>
  );
}
