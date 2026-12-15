# Alertas de dependencias: qué eran y cómo se resolvieron

`npm audit` revisa los paquetes de los que depende un proyecto y avisa cuando alguno tiene una vulnerabilidad publicada. GitHub (Dependabot) hace lo mismo con Python. Esta página explica las alertas que ha tenido el repositorio y cómo se corrigieron.

## Qué importa primero

- **El código que se despliega no estaba afectado.** `npm audit --omit=dev` (solo lo que va a producción) da 0 alertas en `App/`.
- Las alertas estaban en **herramientas de desarrollo**: el linter (ESLint). Solo corren en la computadora de quien programa; no llegan al servidor ni al navegador.

## Alertas del 5 dic 2026

| Paquete | Gravedad | Qué decía | Dónde estaba | Estado |
| --- | --- | --- | --- | --- |
| `cross-spawn` 7.0.6 | Crítica | Inyección de comandos en Windows al ejecutar archivos `.bat` o con argumentos especiales | Dentro de ESLint (solo desarrollo) | **Corregida el 6 dic 2026**: ahora 7.1.2 |
| `minimatch` 11.0.9 | Baja | Una clave especial evita el peso de la caché de patrones | Dentro de `typescript-eslint` (solo desarrollo) | **Corregida**: ahora 11.0.10 |

La corrección de `cross-spawn` fue solo actualizar `App/package-lock.json` (`npm audit fix`, sin `--force`). No cambió ninguna versión mayor ni `package.json`. Después se comprobó: `npm run lint` sin errores, `npm test` con 7 de 7 pruebas pasando y `npm run build` completo.

`minimatch` esperó unos días a propósito: el proyecto solo instala versiones con al menos **7 días** de publicadas (`min-release-age=7` en npm), porque un paquete recién publicado puede estar comprometido.

## Regla que se sigue

1. Antes de cada commit se revisan alertas y paquetes pendientes.
2. Se aplican las correcciones que no rompen compatibilidad. Nunca `--force`, porque puede bajar de versión un framework completo.
3. Se prueba (lint, pruebas y build) antes de aceptar el cambio.
4. Lo que no se puede corregir todavía se anota aquí con su motivo, en lugar de ocultarlo.
