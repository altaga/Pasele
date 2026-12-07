import { BoxList } from "@/components/box-list";
import { BoxArt } from "@/components/ui/art";
import { Hero, HeroText, Page } from "@/components/ui/shell";

export const dynamic = "force-dynamic";

export const metadata = { title: "Pasele · Quiosco", robots: { index: false } };

/** Inicio de la PWA: elige qué caja atiende este celular. */
export default function KioskIndex() {
  return (
    <>
      <Hero>
        <HeroText title="¿Qué caja es esta?" art={<BoxArt />}>
          Deja el teléfono junto a ella, conectado a la corriente.
        </HeroText>
      </Hero>
      <Page className="pb-8">
        <BoxList />
      </Page>
    </>
  );
}
