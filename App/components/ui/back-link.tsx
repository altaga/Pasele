"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Rutas visitadas dentro de la app en esta pestaña. Vive en memoria: al recargar empieza de nuevo,
 * así que «volver» nunca saca a la persona de Pasele hacia otro sitio.
 */
const visited: string[] = [];

/** Registra cada cambio de ruta. Va una sola vez en el layout raíz. */
export function NavHistory() {
  const pathname = usePathname();
  useEffect(() => {
    if (visited.at(-1) === pathname) return;
    if (visited.at(-2) === pathname) visited.pop(); // se regresó un paso
    else visited.push(pathname);
  }, [pathname]);
  return null;
}

/** Flecha de regresar: vuelve a la pantalla de la que se vino; si se entró directo, va a `fallback`. */
export function BackLink({ fallback, label }: { fallback: string; label: string }) {
  const router = useRouter();
  return (
    <Link
      href={fallback}
      aria-label={label}
      className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-surface"
      onClick={(e) => {
        if (visited.length < 2 || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        router.back();
      }}
    >
      <ChevronLeft className="h-6 w-6" aria-hidden="true" />
    </Link>
  );
}
