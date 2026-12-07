# Alertas de dependencias: qué eran y cómo se resolvieron

`npm audit` revisa los paquetes de los que depende un proyecto y avisa cuando alguno tiene una vulnerabilidad publicada. Esta página explica las alertas que tuvo `App/` y por qué se corrigieron como se corrigieron.

## Qué importa primero

- **El código que se despliega no estaba afectado.** `npm audit --omit=dev` (solo lo que va a producción) da 0 alertas en `App/` y en la página de demo de Shopify (`Bounties/shopify/demo-prod/web`).
- Las alertas estaban en **herramientas de desarrollo** (ESLint, el linter). Solo corren en la computadora de quien programa; no llegan al servidor ni al navegador.

## Alertas del 5 dic 2026

| Paquete | Gravedad | Qué decía | Dónde estaba | Estado |
| --- | --- | --- | --- | --- |
| `cross-spawn` 7.0.6 | Crítica | Inyección de comandos en Windows al ejecutar archivos `.bat` o con argumentos especiales | Dentro de ESLint (solo desarrollo) | **Corregida el 6 dic 2026**: ahora 7.1.2 |
| `minimatch` 11.0.9 | Baja | Una clave especial evita el peso de la caché de patrones | Dentro de `typescript-eslint` (solo desarrollo) | **Pendiente de una versión**: ver abajo |

La corrección de `cross-spawn` fue solo actualizar `App/package-lock.json` (`npm audit fix`, sin `--force`). No cambió ninguna versión mayor ni `package.json`. Después se comprobó: `npm run lint` sin errores, `npm test` con 7 de 7 pruebas pasando y `npm run build` completo.

## Por qué `minimatch` no se actualizó el mismo día

La versión que lo corrige (11.0.10) se publicó el 30 nov 2026. Este proyecto instala solo versiones con al menos **7 días** de publicadas (`min-release-age=7` en la configuración de npm). La razón es de seguridad: un paquete recién publicado puede estar comprometido (ya ha pasado en el ecosistema npm) y esperar unos días da tiempo a que la comunidad lo detecte.

Es la misma protección que impidió instalar `cross-spawn` 7.1.2 el 5 dic: era una versión demasiado nueva. No se saltó la regla para cerrar una alerta de gravedad baja en una herramienta que no se despliega.

Para cerrarla cuando se cumpla el plazo:

```powershell
npm --prefix App audit fix
npm --prefix App run lint
npm --prefix App test
npm --prefix App run build
```

## Regla que se sigue

1. Antes de cada commit se revisan alertas y paquetes pendientes.
2. Se aplican las correcciones que no rompen compatibilidad. Nunca `--force`, porque puede bajar de versión un framework completo.
3. Se prueba (lint, pruebas y build) antes de aceptar el cambio.
4. Lo que no se puede corregir todavía se anota aquí con su motivo, en lugar de ocultarlo.
