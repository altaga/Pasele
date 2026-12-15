# Hackatón México 2026 — Fechas, reglas, premios, bounties y entregables

Documento interno de Pasele. Resume lo oficial; **si hay conflicto, prevalecen las fuentes**:

| Fuente | URL |
| --- | --- |
| Reglas | https://hackatonmexico.com/reglas |
| Premios / bounties | https://pey.build/prizes |
| Portal de entrega | https://pey.build/ |
| Sitio | https://hackatonmexico.com/ |
| Docs API Pey | https://docs.pey.mx/ |

Última revisión de reglas citada: **4 de noviembre de 2026**.  
Hora Oficial: **Ciudad de México (UTC−6)**.

---

## 1. Qué es

Hackatón abierto (presencial + digital) para construir experiencias de pago con **CoDi** usando el **API de pey**.  
Organizadores: **pey**, **AI Builders México**, **SpaceXAI**. Aliado: SEDECO CDMX.

- Tema libre (app, negocio, hardware, arte, etc.).
- Condiciones mínimas: **legal** + **integración real** con el API de pey (QR / push / link de cobro + reacción al resultado, p. ej. webhook).
- Nombre del proyecto: **no** usar “pey” ni “CoDi” como si fuera producto oficial → Pasele cumple.

---

## 2. Calendario (crítico)

| Fecha | Evento |
| --- | --- |
| **14 nov 2026** | Arranque nacional (presencial en 7 ciudades + digital). Inicio del Periodo de Construcción. |
| **15 dic 2026, 23:59** | **Cierre de Postulación** — no se admiten proyectos nuevos; lista de integrantes se congela (solo puede bajar). |
| **15 dic 2026, 23:59** | **Cierre de Entregas** en pey.build — sin entregas tardías. |
| **19 dic 2026** | Anuncio de ganadores / proyectos destacados. |
| Hasta ~**31 ene 2027** | Recomiendan mantener demo/video/repo accesibles para difusión. |

### Implicación Pasele (actualizado 11 dic)

| Plazo | Acción |
| --- | --- |
| Antes del **15 dic** | Postular en pey.build (nombre, descripción breve, integrantes). Solicitar/confirmar **ambiente productivo** Pey con tiempo. |
| **hasta el 15 dic** | Seguir construyendo; editar materiales de entrega; **no** cambiar integrantes ni sustituir el proyecto. |
| Antes del **15 dic 23:59** | Entrega completa en el Portal (sección 10). |

---

## 3. Participación (resumen)

- Individual o equipos de **1–5** personas.
- Una persona puede estar en varios equipos/proyectos.
- **Representante**: crea el proyecto, entrega y recibe premios (SPEI a su CLABE).
- Registro gratuito en **pey.build**.
- API Pey productivo: gratuito en el hackatón, con límites; **no** meter API keys en el cliente ni en repos públicos.
- **Ambiente productivo requerido** para que cuente en entregables (mock solo sirve para desarrollo; la entrega debe demostrar cobro real / productivo).

---

## 4. Entregables obligatorios (§10)

Entrega en **https://pey.build/** ≤ **15 dic 23:59** CDMX. Incompleto = no entregado.

| # | Elemento | Límite / nota |
| --- | --- | --- |
| 1 | **Nombre + descripción** | ≤ **500 palabras**. Problema, qué hace, **cómo usa el API de pey** (explícito). |
| 2 | **Demo pública** | URL sin invitación. Si hay login → credenciales de prueba. Hardware sin acceso remoto → video del flujo completo puede sustituir. |
| 3 | **Video demo** | ≤ **3 minutos**. Flujo CoDi: generar cobro → resultado (pago / webhook) → reacción del producto. |
| 4 | **Repo / fuentes** | Opcional, pero recomendado (público o privado con acceso lectura al jurado). |
| 5 | **Declaración de componentes previos/terceros** | Qué existía antes vs qué se hizo en el periodo; o “no hay”. |
| 6 | **Instrucciones de prueba** | ≤ **1000 palabras**. |
| 7 | **Lista final de integrantes** | Debe coincidir con el Portal. |

Opcional: pitch deck, sitio, métricas, testimonios (enlaces públicos o con acceso).

**Congelamiento:** el jurado evalúa la versión entregada. Demo viva: no desplegar cambios sustanciales entre cierre y anuncio.

Checklist local del repo: [entrega-hackaton.md](./entrega-hackaton.md) · terceros: [componentes-terceros.md](./componentes-terceros.md).

---

## 5. Criterios de evaluación (§11)

Cada criterio 1–10; puntaje = promedio ponderado. ≥2 jurados por proyecto.

| Criterio | Peso |
| --- | --- |
| Uso de CoDi y del API de pey | **30%** |
| Impacto y relevancia | **25%** |
| Ejecución técnica | **15%** |
| Experiencia y diseño | **15%** |
| Originalidad | **15%** |

Desempate: primero CoDi/API → luego impacto → luego presidencia del jurado.  
Entre cierre y anuncio pueden pedir demo en vivo ≤20 min o preguntas por Portal.

---

## 6. Premios generales ([pey.build/prizes](https://pey.build/prizes))

Más de **$200,000 MXN** en efectivo entre top 3 + bounties, más meses de planes API. El sitio habla de **>1 millón de pesos en valor** total (efectivo + créditos IA/cloud).

| Lugar | Efectivo | Extra |
| --- | --- | --- |
| **1º** | **$60,000 MXN** | 12 meses plan MAX · Google Day CDMX · promoción |
| **2º** | **$30,000 MXN** | 12 meses plan MAX · Google Day CDMX · promoción |
| **3º** | **$15,000 MXN** | 12 meses plan MAX · Google Day CDMX · promoción |
| **4–10** | — | 12 meses plan MAX · promoción |
| **11–50** | — | 12 meses plan PRO |
| **51–100** | — | 6 meses plan PRO |

Condiciones para cobrar (reglas §14): elegibilidad, datos fiscales/ID/CLABE de la Representante en ≤15 días, carta de aceptación; pago SPEI ≤30 días; retención ISR aplicable.

---

## 7. Bounties (aparte del ranking general)

| Bounty | Premio | Notas |
| --- | --- | --- |
| **Shopify** (patrocina pey) | **$60,000 MXN** + 12 meses MAX | Un ganador; puede quedar desierto |
| **WordPress** (patrocina pey) | **$60,000 MXN** + 12 meses MAX | Un ganador; puede quedar desierto |

### Stack exigido para bounties pey

| Pieza | Requisito |
| --- | --- |
| Infra | **AWS CDK** (todo el deploy) |
| APIs | **Lambda + API Gateway**, funciones en **Python** |
| Datos | **DynamoDB** (si hay persistencia) |

**Importante (IP):** un bounty **no** es premio ordinario: el ganador **cede derechos patrimoniales** del entregable del reto al patrocinador. Inscripción voluntaria en el Portal.

### Pasele y bounties (estrategia dual)

| Entregable | Path | Rol |
| --- | --- | --- |
| Pasele web (general) | raíz del repo | Ranking 1–100; IP propia |
| Shopify bounty | [codi-gateway-shopify](https://github.com/altaga/codi-gateway-shopify) | App + CDK/Lambda/DynamoDB; cesión si gana |
| WordPress bounty | [codi-gateway-woocommerce](https://github.com/altaga/codi-gateway-woocommerce) | Plugin Woo + CDK/Lambda/DynamoDB; cesión si gana |

Cada bounty vive en su propio repositorio.
Inscribir ambos en pey.build ≤ **15 dic** con entregables **distintos** (§15.2–15.4).

---

## 8. Prohibiciones que nos tocan (resumen §7)

Relevante para casilleros / pagos / biometría:

- No concentrar pagos de terceros (una cuenta dueña / no “marketplace de cobros ajenos”).
- No crowdfunding, crédito, cripto, apuestas, etc. (salvo excepciones con permiso).
- No engañar al pagador; no phishing; no keys en cliente.
- Consentimiento explícito para cara; no presentar Pasele como producto oficial Banxico/pey.

Dudas: **legal@pey.mx** antes del cierre de postulación.

---

## 9. Checklist operativo Pasele

- [ ] Cuenta + equipo en **pey.build**
- [ ] **Postulación** antes del **15 dic 23:59**
- [ ] Credenciales Pey **productivas** (no solo `MOCK_PAYMENTS`)
- [ ] Webhook público → `/api/webhooks/pey` (túnel o deploy)
- [ ] Demo pública URL estable
- [ ] Video ≤3 min (guion en README raíz)
- [ ] Descripción ≤500 palabras (mencionar API Pey)
- [ ] Instrucciones ≤1000 palabras
- [ ] Declaración de terceros actualizada
- [ ] Entrega final ≤ **15 dic 23:59**
- [ ] No cambios sustanciales en demo viva hasta el **19 dic**

---

## 10. Enlaces rápidos del repo

- [Arquitectura](./arquitectura.md)
- [Integración Pey](./integracion-pey.md)
- [Checklist entrega](./entrega-hackaton.md)
- [Componentes terceros](./componentes-terceros.md)
- [README raíz](../../README.md) — setup local
