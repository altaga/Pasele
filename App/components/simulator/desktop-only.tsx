"use client";

import { useSyncExternalStore } from "react";
import { BoxSimulator } from "./box-simulator";

/** Mismo corte que la página (lg = 1024 px): en el celular la caja simulada no se monta ni consulta al servidor. */
const QUERY = "(min-width: 1024px)";

const subscribe = (cb: () => void) => {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

export function DesktopBoxSimulator() {
  const desktop = useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
  return desktop ? <BoxSimulator /> : null;
}
