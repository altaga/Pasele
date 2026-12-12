# Contexto completo para otro agente — Hackatón México 2026, Pey y Pasele

Documento de traspaso. Está escrito para que un agente (o una persona) que llega sin contexto pueda continuar el trabajo. Todo lo que aparece aquí salió del repositorio, de la conversación de trabajo o de las páginas oficiales del hackatón; lo que **no** se pudo comprobar está marcado como tal.

> **Regla de oro de este documento:** no contiene secretos y tú tampoco debes escribirlos en ningún lado (código, commits, documentos, chat). Ver la sección 14.

Fecha de este documento: **11 dic 2026**. Zona horaria oficial del hackatón: **Ciudad de México (UTC−6)**.

---

## 0. Resumen en 60 segundos

- **Quién:** Víctor Altamirano (el usuario; escribe en español, a veces desde el celular). Participa en el **Hackatón México 2026**, organizado por **pey**, **AI Builders México** y **SpaceXAI**, con SEDECO CDMX como aliado.
- **Qué hay que construir en el hackatón:** una experiencia de pago con **CoDi** (el sistema de cobros por QR de Banxico) usando el **API de Pey**. Tema libre, pero con integración real: crear un cobro (QR/push/link) y reaccionar al resultado (webhook).
- **Qué construyó Víctor:** tres proyectos independientes en un solo repositorio (`C:\Users\VAI\Github\Pasele`):
  1. **Pasele Web** (`App/`) — compite en el ranking general. «Pásale. Cara solo si importa»: abres una caja, un casillero o una entrega pagando con CoDi; si lo que protege es valioso, antes se confirma tu rostro.
  2. **CoDi Gateway para Shopify** (`Bounties/shopify/`) — compite en el bounty de Shopify.
  3. **CoDi Gateway para WooCommerce** (`Bounties/wordpress/`) — compite en el bounty de WordPress.
- **Hardware:** una caja física con una **M5Stack Core2** y un **servo** (`Firmware/caja-core2/`) que abre la tapa cuando Pasele confirma el pago.
- **Fechas vigentes (oficiales, vistas en la página de reglas el 10 dic 2026):** postulación y entregas cierran el **15 dic 2026 a las 23:59 CDMX**; resultados el **19 dic 2026**. Los documentos del repo ya se actualizaron el 11 dic 2026 a estas fechas (ver sección 3).
- **Producción de Pasele Web:** `https://pasele-six.vercel.app` (Vercel).
- **Demos de los bounties:** Shopify `https://codi-shopify-prueba.vercel.app` · WooCommerce `https://codi-woo-prueba.vercel.app` (las dos respondían 200 el 10 dic 2026).

---

## 1. El hackatón

### 1.1 Qué es

Hackatón abierto (presencial + digital) para construir experiencias de pago con **CoDi** usando el **API de pey**. Organizan **pey**, **AI Builders México** y **SpaceXAI**; aliado: SEDECO CDMX.

- Tema libre (app, negocio, hardware, arte, etc.).
- Condiciones mínimas: que sea **legal** y que tenga **integración real** con el API de pey (crear QR / push / link de cobro **y** reaccionar al resultado, por ejemplo con un webhook).
- El nombre del proyecto **no** puede usar «pey» ni «CoDi» como si fuera un producto oficial. «Pasele» cumple.
- Arrancó el **14 nov 2026** (presencial en 7 ciudades + digital).

### 1.2 Fuentes oficiales (si hay conflicto, mandan estas)

| Fuente | URL |
| --- | --- |
| Reglas | https://hackatonmexico.com/reglas |
| Premios y bounties | https://pey.build/prizes |
| Portal de entrega | https://pey.build/ |
| Sitio del hackatón | https://hackatonmexico.com/ |
| Documentación del API de Pey | https://docs.pey.mx/ |
| Contacto legal (dudas) | legal@pey.mx |

La última revisión de reglas citada en los documentos del repo es del **4 nov 2026**; el 10 dic 2026 la página de reglas mostraba fechas nuevas (sección 3).

### 1.3 Participación

- Individual o equipos de **1 a 5** personas; una persona puede estar en varios equipos o proyectos.
- Una **Representante** (la persona que crea el proyecto) entrega y recibe los premios por SPEI a su CLABE.
- El registro en **pey.build** es gratuito.
- El API de Pey productivo es gratuito durante el hackatón, con límites. **Nunca** meter API keys en el cliente ni en repos públicos.
- **El ambiente productivo es requisito** para que el proyecto cuente en los entregables: el modo simulado sirve para desarrollar, pero la entrega debe demostrar un cobro real.

### 1.4 Entregables obligatorios (reglas §10)

Se entregan en https://pey.build/ antes del cierre. Si falta algo, cuenta como no entregado.

| # | Elemento | Límite / nota |
| --- | --- | --- |
| 1 | Nombre + descripción | ≤ 500 palabras. Debe explicar el problema, qué hace y **cómo usa el API de pey**. |
| 2 | Demo pública | URL sin invitación. Si hay login, dar credenciales de prueba. Si es hardware sin acceso remoto, un video del flujo completo puede sustituirla. |
| 3 | Video demo | ≤ 3 minutos. Debe mostrar: generar el cobro → resultado del pago (webhook) → reacción del producto. |
| 4 | Repo / fuentes | Opcional pero recomendado (público, o privado con acceso de lectura al jurado). |
| 5 | Declaración de componentes previos y de terceros | Qué existía antes y qué se hizo en el periodo; o «no hay». |
| 6 | Instrucciones de prueba | ≤ 1000 palabras. |
| 7 | Lista final de integrantes | Debe coincidir con el Portal. |

Opcionales: pitch deck, sitio, métricas, testimonios. **Congelamiento:** el jurado evalúa la versión entregada; con demo viva no se deben desplegar cambios sustanciales entre el cierre y el anuncio. Entre cierre y anuncio pueden pedir una demo en vivo de ≤ 20 min o preguntas por el Portal.

### 1.5 Criterios de evaluación (reglas §11)

Cada criterio vale 1–10; el puntaje es el promedio ponderado; cada proyecto lo ven al menos 2 jurados.

| Criterio | Peso |
| --- | --- |
| Uso de CoDi y del API de pey | **30 %** |
| Impacto y relevancia | **25 %** |
| Ejecución técnica | **15 %** |
| Experiencia y diseño | **15 %** |
| Originalidad | **15 %** |

Desempate: primero el uso de CoDi/API, luego el impacto, luego la presidencia del jurado.

### 1.6 Premios generales (según https://pey.build/prizes, revisado en los docs del repo)

| Lugar | Efectivo | Extra |
| --- | --- | --- |
| 1.º | $60,000 MXN | 12 meses de plan MAX · Google Day CDMX · promoción |
| 2.º | $30,000 MXN | 12 meses de plan MAX · Google Day CDMX · promoción |
| 3.º | $15,000 MXN | 12 meses de plan MAX · Google Day CDMX · promoción |
| 4.º–10.º | — | 12 meses de plan MAX · promoción |
| 11.º–50.º | — | 12 meses de plan PRO |
| 51.º–100.º | — | 6 meses de plan PRO |

Más de $200,000 MXN en efectivo entre el top 3 y los bounties; el sitio habla de más de un millón de pesos en valor total (efectivo + créditos de IA/nube). Para cobrar: elegibilidad, datos fiscales/ID/CLABE de la Representante en ≤ 15 días, carta de aceptación; pago por SPEI en ≤ 30 días; con retención de ISR aplicable (reglas §14).

### 1.7 Bounties (aparte del ranking general)

| Bounty | Premio | Notas |
| --- | --- | --- |
| **Shopify** (patrocina pey) | $60,000 MXN + 12 meses de plan MAX | Un ganador; puede quedar desierto |
| **WordPress** (patrocina pey) | $60,000 MXN + 12 meses de plan MAX | Un ganador; puede quedar desierto |

**Stack exigido para los bounties de pey:** infraestructura con **AWS CDK**; APIs con **Lambda + API Gateway** con funciones en **Python**; datos en **DynamoDB** (si hay persistencia).

**Propiedad intelectual:** un bounty **no** es un premio ordinario: quien gana **cede los derechos patrimoniales** del entregable del reto al patrocinador. La inscripción en un bounty es voluntaria en el Portal. Por eso cada bounty se entrega como un proyecto **distinto y separado** de Pasele Web (reglas §15.2–15.4).

### 1.8 Prohibiciones que le tocan a Pasele (reglas §7, resumen)

- No concentrar pagos de terceros (la cuenta que cobra debe ser la dueña; nada de «marketplace de cobros ajenos»).
- Nada de crowdfunding, crédito, cripto, apuestas, etc. (salvo permiso expreso).
- No engañar al pagador, no hacer phishing, no poner API keys en el cliente.
- Pedir **consentimiento explícito** para la cara.
- No presentar el proyecto como producto oficial de Banxico ni de pey.

---

## 2. Pey y CoDi

- **CoDi** es el sistema de cobros por QR de Banxico. **Pey** (https://docs.pey.mx/) es un API que lo expone.
- **Crear un cobro:** `POST https://api.pey.mx/codi/qr` con `Authorization: Bearer <PEY_API_KEY>`. Cuerpo: `amount`, `concept`, `expiration`, `numRef`, `metadata`. Devuelve el `qrString` que se dibuja como QR.
- **Aviso de pago (webhook):** evento `codi.qr.payment_received`, firmado con **Standard Webhooks** (cabeceras `webhook-id`, `webhook-timestamp`, `webhook-signature`; HMAC-SHA256 con el secreto del webhook, que empieza con `whsec_`). Hay que deduplicar por `transactionId`.
- **Consultar un cobro:** `GET /transaction/codi/qr/{id}` (se usa como respaldo del webhook en el bounty de WooCommerce).
- La llave de API (`PEY_API_KEY`) y el secreto del webhook (`PEY_WEBHOOK_SECRET`) son secretos: viven solo en el servidor.
- **Cuenta de pruebas:** la cuenta del portal llamada **«Testing»**, con la tienda **«Pasele»** conectada, es la que se usa para pruebas. Los pagos a esa cuenta **no se devuelven** y pueden mover dinero real: se cobra **$0.01 MXN** y se pide permiso antes de crear cobros de prueba reales. No guardar nombre del titular ni CLABE en el repo.
- **Un solo webhook para todo:** `Hook/` es un router operativo (una sola URL `POST /pey`) que reparte cada aviso al proyecto correcto según el `product` que cada proyecto manda en la metadata del cobro. Los tres proyectos usan la misma API key y el mismo secreto de webhook. **`Hook/` es infraestructura del usuario y nunca se entrega** en ningún bounty.

---

## 3. Fechas: qué dicen los documentos y qué dice la página oficial

| Evento | Antes en el repo | Página oficial el 10 dic 2026 (ya aplicada) |
| --- | --- | --- |
| Cierre de postulación | 10 dic 23:59 | **15 dic 23:59 CDMX** |
| Cierre de entregas | 12 dic 23:59 | **15 dic 23:59 CDMX** |
| Resultados | 14 dic | **19 dic** |

Los tres archivos con fechas viejas (`Docs/docs/hackaton-mexico-2026.md`, `Docs/docs/entrega-hackaton.md` y `Bounties/README.md`) se corrigieron el 11 dic 2026. Antes de actuar, **vuelve a abrir https://hackatonmexico.com/reglas**: las fechas pueden volver a cambiar.

Mantener demo, video y repo accesibles hasta ~31 ene 2027, por si los usan para difusión.

---

## 4. El repositorio

Ruta local: `C:\Users\VAI\Github\Pasele` (Windows 11; Git Bash y PowerShell). Rama principal: `main`. Sin remoto configurado en el checkout que se revisó.

| Carpeta | Qué es |
| --- | --- |
| `App/` | **Pasele Web** — Next.js 16 + TypeScript + Prisma/PostgreSQL |
| `Bounties/shopify/` | **CoDi Gateway para Shopify** (CDK + Lambda Python + DynamoDB + demo en Vercel) |
| `Bounties/wordpress/` | **CoDi Gateway para WooCommerce** (CDK + Lambda Python + DynamoDB + plugin PHP + demo en Vercel) |
| `Bounties/ops/`, `deploy-live.*` | Políticas de IAM y scripts para actualizar los stacks ya desplegados |
| `Bounties/textos-entrega-pey-build.md` | Textos listos para pegar en el Portal |
| `Bounties/evidencia-produccion.md` | Estado real de los stacks leído de AWS |
| `Firmware/caja-core2/` | Firmware de la caja (PlatformIO) |
| `Hook/` | Webhook único de Pey (infra del usuario, no entregable) |
| `Docs/docs/` | Documentación de Pasele Web y del hackatón |
| `Docs/brand/` | Logos y banner |
| `Docs/privateDocs/` | Notas internas (sin secretos) |
| `AGENTS.md` | Aviso: **este Next.js tiene cambios incompatibles** con lo que se conoce; leer `node_modules/next/dist/docs/` antes de escribir código |

Hay unas 65 confirmaciones (commits). Los tres proyectos **no comparten código, marca ni funcionalidad**: cada bounty se presenta como si fuera el único proyecto (logo y color propios; Shopify en violeta con etiqueta de precio y QR, WooCommerce en coral con módulos de QR), con su propio manejador de webhook y su propio `local/`. Existen copias locales sin remoto de cada bounty en `C:\Users\VAI\Github\codi-gateway-shopify` y `codi-gateway-woo`, hechas con `git archive` el 7 dic 2026; **la fuente de verdad es `Pasele/Bounties/<nombre>`** y esas copias hay que refrescarlas si se cambia algo.

---

## 5. Pasele Web (`App/`)

### 5.1 La idea

**«Pásale. Cara solo si importa.»** Pasele permite abrir casilleros, equipos o entregas con un pago CoDi: al confirmarse el cobro, el acceso se libera de inmediato. Si lo que se protege exige más control (documentos, bienes de alto valor, verificación de identidad), antes de abrir se pide una **confirmación facial** con la cámara. Lleva un aviso: no es un producto bancario oficial.

### 5.2 Stack

Next.js 16.4 (App Router) · React 19 · TypeScript · Tailwind CSS · primitivas Radix UI (estilo shadcn) · PostgreSQL + Prisma 5 · Pey CoDi QR + webhooks firmados · Amazon Rekognition (servidor) · PWA de quiosco para el celular junto a la caja · tipografías Schibsted Grotesk e IBM Plex Mono · `qrcode` para dibujar el QR. En producción: **Vercel** con base PostgreSQL gestionada en **Neon**.

### 5.3 Los tres demos

| Demo | Ruta | Qué pasa |
| --- | --- | --- |
| 1. Caja | `/kiosko/asset_caja` | Se paga $0.01 con CoDi y la caja se abre |
| 2. Caja valiosa | `/kiosko/asset_caja_valiosa` | Primero se confirma la cara de la persona autorizada; solo si coincide aparece el QR; al pagar, abre |
| 3. Contra entrega | `/entregas` (solo operador) | El repartidor cobra con CoDi; desde `COD_IDENTITY_THRESHOLD_MXN` primero se confirma la cara de quien recibe y luego aparece el QR |

Otras rutas: `/` (cajas), `/kiosko` (PWA del celular que va pegado a la caja; se instala con «Agregar a la pantalla de inicio»), `/entregas/[id]` (cobro de una entrega), `/ops` (consola del operador). Una **entrega** es un casillero lógico de tipo `delivery`: no tiene chapa, no vence tras el pago y termina en `delivered` cuando el repartidor la confirma.

### 5.4 Estados y reglas de acceso

Estados de un casillero: `locked` → (`awaiting_face`) → `awaiting_payment` → `unlocked` → `locked`. Con verificación, el rostro se valida **antes** y el QR de Pey solo se genera si coincide; sin verificación pasa directo a `awaiting_payment`. En una caja cada estado distinto de `locked` tiene fecha límite; en una entrega no hay límite tras el pago y el estado final es `delivered`.

- El monto pagado debe ser **igual** al cobrado; si no, no se abre y queda registrado.
- Un casillero tiene un solo titular a la vez: el navegador que generó el cobro.
- `sensitivity = none`: el pago confirmado libera el acceso.
- Cualquier otra sensibilidad: rostro que coincida (se valida antes de generar el QR) y pago confirmado, con una persona que el **operador** registró antes en `/ops`. Máximo **5 intentos** por cobro.
- Un pago permite **una** apertura y vence a los `UNLOCK_TTL_MINUTES`.
- Sin `PEY_API_KEY` y `PEY_WEBHOOK_SECRET` **no se generan cobros**: no hay modo simulado.

### 5.5 Actores

| Actor | Cómo se identifica | Puede |
| --- | --- | --- |
| Titular | Cookie `__Host-` creada al generar el cobro | Ver su QR, verificar su rostro, cerrar su casillero |
| Operador | Contraseña → cookie `__Host-` (sesión guardada en la base, 8 intentos de login por ventana) | Registrar y borrar rostros, cerrar casilleros, ver eventos, crear y cobrar entregas |
| Chapa (la caja) | Firma Standard Webhooks con `DEVICE_SECRET` | Recoger aperturas pendientes |
| Repartidor | Es operador y usa el mismo teléfono que generó el cobro | Cobrar una entrega y confirmarla |
| Pey | Firma Standard Webhooks | Confirmar pagos |

### 5.6 Modelo de datos (Prisma)

`Device`, `Asset` (casillero o entrega: `kind` = `locker`/`delivery`, `sensitivity` = `none`/`identity`/…, `priceMxn`, `status`, `activeChargeId`, `stateExpiresAt`), `Charge` (cobro: `holderHash`, `peyQrId`, `amount`, `numRef`, `status`, `transactionId`, `qrString`, `faceAttempts`), `Enrollment` (rostro autorizado: solo guarda el `faceId` de Rekognition y la fecha de consentimiento; **ninguna foto**), `AccessEvent` (bitácora), `ProcessedWebhook` (idempotencia), `OperatorSession`, `DeviceNonce`, `RateBucket` (límites de frecuencia en base de datos).

**Cambio reciente (11 dic):** `Enrollment.faceId` ya **no es único**; ahora es único el par `(assetId, faceId)`. Así un mismo rostro puede estar autorizado en varios casilleros (se usa para la entrega rápida). Borrar los rostros de un casillero solo los borra de Rekognition si ningún otro casillero los usa.

### 5.7 Reconocimiento facial (Amazon Rekognition)

- La comparación se hace **en el servidor**. El navegador solo manda una foto JPEG de 640 px y nunca recibe credenciales de AWS.
- `IndexFaces` al registrar a una persona (operador, o destinatario de una entrega); `SearchFacesByImage` para verificar; `DeleteFaces` al borrar. En la base de Pasele solo queda el `faceId` y el consentimiento; en AWS queda el vector del rostro en la colección. **La foto no se guarda en ningún lado.**
- Un casillero solo se abre si el rostro encontrado es **uno de los registrados para ese casillero**, aunque la colección tenga rostros de otros.
- Configuración: colección en `us-east-1` (id por variable de entorno), usuario de IAM con permisos mínimos (`IndexFaces`, `SearchFacesByImage`, `DeleteFaces` sobre esa colección). `FACE_MIN_SIMILARITY` (0–100, por defecto 95; AWS recomienda 99 para seguridad).
- Se pide **consentimiento explícito** antes de cada foto y se explica que se envía a Amazon Rekognition. Sin credenciales, la verificación responde `503`.
- **Límites conocidos:** no hay prueba de vida (una foto de la cara podría pasar; el siguiente paso sería Rekognition Face Liveness); en contra entrega solo se compara con la foto tomada al crear el pedido, sin validar credencial oficial.
- El nombre que se muestra al verificar («Identidad confirmada: …») es el que el operador guardó al registrar ese rostro; nunca se adivina.

### 5.7.1 Estado actual del rostro registrado en producción

Hay **un solo rostro registrado**: el de Víctor Altamirano (nombre guardado como «Victor Altamirano»). Es el único.

### 5.8 Cambios recientes en la app

- Nombre del rostro verificado en pantalla (commit `f6d275a`, desplegado).
- Festejo «¡Pásale!» con confeti al abrirse la caja y «¡Entregado!» en entregas (`9147904`, desplegado).
- **Entrega rápida en un clic (`3a1730f`, desplegado el 11 dic 2026):** en `/entregas`, arriba de «Nueva entrega», aparece un botón por cada persona con rostro registrado («Entrega para Victor Altamirano»). Crea una entrega de **$0.01** que exige confirmar el rostro aunque el monto sea bajo y reutiliza el registro de Rekognition, **sin otra foto**. El esquema de producción ya se actualizó (se verificó antes que no había duplicados) y se desplegó; en producción se comprobó que la lista de personas ya trae a Víctor. **No se creó ninguna entrega de prueba en producción**; el primer clic real lo da el usuario.
- **Contraseña de operador:** el 10 dic el usuario no podía entrar en producción. Se reemplazó `OPERATOR_PASSWORD` en Vercel (producción) por la de `App/.env` y se redesplegó; se probó el inicio y cierre de sesión contra producción (200/200). Ahora local y producción usan la misma. *Aviso para el siguiente agente:* Vercel no deja leer las variables marcadas como sensibles, y devuelve un marcador corto en su lugar; no concluyas el largo de una contraseña leyendo `vercel env pull`.

### 5.9 Seguridad (resumen de lo implementado)

Cookies `__Host-` (`Secure; HttpOnly; SameSite=Strict; Path=/`), protección contra peticiones de otro sitio (`Sec-Fetch-Site` + cabecera `x-pasele-csrf`), CSP con nonce, límites de frecuencia guardados en la base (no solo en memoria), comparación de contraseña con hash y `timingSafeEqual`, idempotencia de webhooks en la misma transacción que aplica el pago, un pago = una apertura, y la caja solo obedece aperturas entregadas tras una consulta firmada. Revisión de dependencias documentada en `Docs/docs/dependencias-seguridad.md` (`npm audit --omit=dev` da 0 alertas; solo había alertas en herramientas de desarrollo).

---

## 6. La caja física (`Firmware/caja-core2/`)

### 6.1 Hardware

**M5Stack Core2** (ESP32, pantalla táctil de 320×240, PMIC AXP; v1.1 con AXP2101 sospechado, **no verificado**) + **servo** en el Port A (señal GPIO 33, cable amarillo; positivo a 5 V **de una fuente aparte**, tierra común con la Core2). La tapa se abre con el servo: **abierta = 12°, cerrada = 35°**. Un celular con la PWA `/kiosko/<caja>` va pegado a la caja y muestra el QR; el celular y la caja **no se hablan entre sí**, los dos hablan con Pasele.

### 6.2 Cómo funciona

1. **Aviso por AWS IoT (MQTT sobre TLS):** al confirmarse un pago, Pasele publica en `pasele/devices/<deviceId>/nudge`. No abre nada: solo hace que la caja consulte ya.
2. **Consulta firmada por HTTPS:** `POST /api/devices/<deviceId>/unlock` con firma Standard Webhooks (`DEVICE_SECRET`). Si hay una apertura pagada, Pasele la entrega **una sola vez** y la caja abre.
3. **Red de seguridad:** si MQTT cae, consulta cada 3 s; con MQTT conectado, cada 30 s.
4. Garantías: valida los certificados de AWS y de Pasele (nunca `setInsecure`); el servo solo va entre abierta y cerrada, de grado en grado (35 ms por grado) para no jalar picos de corriente; la apertura por pago queda abierta hasta un toque en el botón central; el servo se suelta (se deja sin señal) al terminar de cerrar.

Contrato completo en `Docs/docs/iot-caja.md`; `App/scripts/device-poll.mjs` hace de chapa para pruebas sin hardware.

### 6.3 Pantalla y botones

Misma identidad que la app (turquesa, logo de la caja, una luz amarilla); lienzo en memoria que se muestra de una vez (sin parpadeo). Escenas: arranque, lista («Pasele» / «Esperando un pago»), con problema, apertura (anillo con cuenta regresiva) y detalles. En la esquina superior derecha hay un **porcentaje de batería** (rojo bajo 20 %, rayo al cargar). Los tres botones del frente son zonas táctiles que se leen **directo del chip FT6336U** por I2C cada ~5 ms, **sin antirrebote** (M5Unified perdía toques). Izquierdo/derecho: detalles; central: cierra tras un pago y, con **5 toques seguidos** (cada uno a menos de 1.5 s), es la llave de mantenimiento.

### 6.4 Actualización por Wi-Fi (OTA)

La caja ya está armada y el USB es difícil de alcanzar, así que se implementó **ArduinoOTA** (puerto 3232, nombre `caja-pasele`; el nombre mDNS a veces no resuelve, y entonces se usa la IP). La contraseña de OTA vive en `include/secrets.h` (fuera de git, mínimo 16 caracteres; sin ella la OTA queda apagada). `scripts/ota_auth.py` la lee de ahí y le quita `--debug` a espota (que la imprimiría). Durante la actualización la pantalla muestra el avance y el servo no se mueve. Hay dos espacios de programa de 6.25 MB; el firmware ocupa la mitad de uno. Límite conocido: la OTA confía en la red local y no hay firma del binario ni vuelta atrás automática.

Comando típico (PowerShell, `pio` no está en el PATH), con reintentos porque el Wi-Fi es débil (a veces falla con «Error Uploading» o «No response»):

```powershell
& "$env:USERPROFILE\.platformio\penv\Scripts\pio.exe" run -d Firmware\caja-core2 -e ota -t upload --upload-port 192.168.1.220
```

La caja estaba en la IP `192.168.1.220` (red Wi-Fi «LauraInt»; la PC en `192.168.1.169` por Ethernet). Por USB se usaba el puerto COM12 (no tocar COM5, es otro dispositivo). La primera OTA exige haber grabado por USB un firmware ≥ 0.2.0.

### 6.5 El servo: historia de los brincos (lee esto antes de tocar `lock.cpp`)

El requisito de Víctor es **absoluto**: *«NO permitas que jamás brinque el motor»*, y *«no uses la EEPROM, se gasta»* (**nunca** escribir estado del servo en flash/NVS).

Lo que se hizo y se aprendió, en orden:

1. **ESP32Servo** mandaba un pulso de 90° al reconectar → se eliminó; ahora el servo usa **LEDC** directo (canal 14, 50 Hz, 16 bits).
2. **M5Unified** buscaba pantallas externas en el Port A y le mandaba pulsos de reloj I2C al pin del servo → se desactivó (`external_display_value = 0`, etc.).
3. El pin se deja en **bajo y trabado** (`gpio_hold_en`) desde un constructor que corre antes de `setup()`, y el firmware recuerda el último ángulo en **memoria RTC** (`RTC_NOINIT_ATTR`, RAM que sobrevive a reinicios por software, **sin escribir flash**).
4. **Cortar la corriente del servo en reposo** (0.2.9) causó **reinicios por brownout** al volver a encenderla (elevador + servo) → se revirtió (0.2.10). Los 5 V del Port A quedan siempre encendidos.
5. **Causa raíz de varios brincos (corregida en 0.2.13):** `ledcAttachPin` copia el ancho de pulso **activo** del canal, y el ancho nuevo solo se aplica en el siguiente ciclo. Al conectar tomaba el ancho anterior (0 en el arranque = ningún pulso), y el primer pulso real salía un paso después (por ejemplo 34°), de ahí el brinco al ángulo «más cerrado» al pulsar 5 veces. Ahora se espera a que el hardware ya tenga el ancho nuevo, se conecta en la parte baja del ciclo y se vuelve a escribir.
6. Una hipótesis equivocada (0.2.12): suponer que el pestillo empujaba al servo y por eso dejar la señal siempre encendida. **El pestillo es flotante** (nada jala a nada), así que se revirtió: la señal se suelta tras cerrar.
7. En 0.2.13 el pulso directo al encender hizo que **la Core2 se apagara de golpe** (el servo salía a toda velocidad desde una posición desconocida y el pico de corriente tumbaba la placa). En 0.2.14 se quitó el pulso en arranque en frío.
8. **Versión actual (0.2.15, commit `3aab45c`):** Víctor pidió *«al encender, mándale un pulso a 45° SÍ o sí, que dure unos segundos para que 100 % llegue a donde va»*. Ahora, al encender, el servo va **siempre a 45° y se sostiene 3 s**: de grado en grado si el firmware sabe dónde quedó (reinicio por software), o con el pulso directo en un arranque en frío; después suelta la señal. Cerrada sigue en **35°** y abierta en **12°**; la primera apertura sale desde 45°. **Esta versión no se ha observado en el hardware**; el usuario iba a probarla con la batería al 100 %. Si la caja vuelve a apagarse en frío, la solución real es una fuente de 5 V aparte para el servo.
9. Lo único que el firmware **no puede** controlar es un **arranque en frío** (sin batería ni USB): ahí el pin flota hasta que corre el programa. La solución es de hardware: una **resistencia de 10 kΩ** entre la señal (amarillo) y tierra. Ningún puerto (A, B o C) evita esto: todos flotan en el arranque. Esta recomendación **sigue abierta**.

### 6.6 Versión y estado del firmware

`FW_VERSION = "0.2.15"`, subida por OTA con éxito (`SUCCESS`) y confirmada en la red tras reiniciarse. **Sin probar en el dispositivo:** cómo se ve la pantalla, cómo se mueve el servo y qué PMIC trae realmente (no hay lectura serial disponible). El flujo completo con pago real (aviso, servo, tiempos) **no está probado de punta a punta** según el propio README del firmware.

### 6.7 Qué no se debe hacer con la caja

- No imprimir ni guardar: contraseñas de Wi-Fi, `OTA_PASSWORD`, certificado y llave de AWS IoT, `DEVICE_SECRET`. `include/secrets.h` y `certs/` están en `.gitignore`.
- No usar flash/EEPROM/NVS para el estado del servo.
- No volver a cortar la alimentación del servo entre movimientos.
- No dejar el servo energizado sin necesidad (se suelta la señal al terminar de cerrar).

---

## 7. Bounty Shopify — CoDi Gateway para Shopify

Pasarela de cobros CoDi independiente para tiendas Shopify. El comercio genera un cobro CoDi para una orden en MXN, muestra el QR y **confirma el pago solo cuando el backend verifica el evento firmado por Pey**.

**Cómo usa el API de Pey:**
1. Crea el cobro con `POST /codi/qr` en MXN con la llave de Pey guardada en **AWS Secrets Manager** del comercio.
2. Recibe `codi.qr.payment_received` en `POST /webhooks/pey`, verifica la firma Standard Webhooks y deduplica por `transactionId`.
3. Al confirmarse, el cobro pasa a `paid` con el `transactionId` verificado.
4. Con ese pago verificado, marca el pedido como pagado en Shopify (**Admin GraphQL `orderMarkAsPaid`**) solo si el pedido debe exactamente el importe cobrado, en MXN, y guarda en su nota la transacción de Pey. Los cobros se borran a los 90 días.

**Arquitectura BYO** (Bring Your Own Infrastructure): cada comercio despliega `CodiShopifyStack` en **su propia cuenta de AWS** con CDK: HTTP API Gateway, 3 Lambdas Python 3.12 (`codi-shopify-create-charge`, `-get-status`, `-webhook-pey`), 4 tablas DynamoDB `codi-shopify-*`, Secrets Manager, y emite su llave de comercio (`cgshp_live_…`) con una CLI. La demo es una página **Next.js con Server Actions como proxy**, de modo que la llave y las URLs nunca llegan al navegador. Sin llave de Pey, el cobro responde `503`.

**Probado en producción:** cobros reales de $0.01 MXN pagados con app bancaria el **6 dic 2026** dejaron pagados los pedidos **#1003 y #1004** de una tienda Shopify de desarrollo (con las transacciones de Pey en la nota). 46 pruebas automatizadas (DynamoDB Local; no llaman a Pey ni a AWS real). Stack en AWS: `codi-gateway-shopify`, región `us-east-1`, `UPDATE_COMPLETE`.

**Alcance honesto:** no es un método de pago dentro del checkout nativo de Shopify (eso requiere aprobación como *Payments Partner*). La página crea el pedido con la Admin API y queda pendiente hasta que el cobro se confirma.

**URL de la demo:** https://codi-shopify-prueba.vercel.app

---

## 8. Bounty WordPress — CoDi Gateway para WooCommerce

Plugin nativo de WooCommerce (**`codi-gateway-woo` 1.3.0**, GPL-2.0+) más un backend serverless propio, para cobrar pedidos en MXN con CoDi mediante Pey.

**Cómo usa el API de Pey:**
1. Al finalizar el pedido con «Pago con CoDi (QR)», el plugin llama a `POST /charges` del backend del comercio, que crea el QR en Pey (`POST /codi/qr`) en MXN con idempotencia por pedido.
2. Pey avisa en `POST /webhook/pey`; el backend verifica la firma Standard Webhooks, valida el monto (±0.01 MXN) y marca el cobro `paid` una sola vez.
3. Respaldo del webhook: cuando la tienda pregunta por un cobro pendiente, el backend consulta las transacciones del QR en Pey (`GET /transaction/codi/qr/{id}`, como máximo una vez cada 15 s) y solo acepta una transacción `PAID` por el monto exacto.
4. El plugin detecta `paid` por *polling* AJAX (protegido con nonce + `order_key`) o con su revisión cada 5 min en Action Scheduler (pedidos de las últimas 24 h), y llama a `payment_complete()`.

**Estándares y seguridad:** compatible con **WooCommerce Checkout Blocks** (`AbstractPaymentMethodType` + `registerPaymentMethod`) y **HPOS** (`custom_order_tables`). Cada comercio despliega `CodiWpStack` (CDK; API Gateway REST, 4 Lambdas Python 3.12 —`CreateChargeFn`, `GetStatusFn`, `WebhookPeyFn`, `WhoamiFn`—, DynamoDB de una sola tabla `codi-wp-charges`, Secrets Manager, alarmas de CloudWatch y un tema SNS) en su propia cuenta. La llave de comercio (`cgwp_live_…`) se guarda como hash SHA-256 en DynamoDB y **cifrada con libsodium** en WordPress. Falla cerrado: sin llave de Pey, `503`.

**Probado en producción:** tres cobros reales de $0.01 MXN pagados el **5 dic 2026** dejaron el pedido como pagado en una tienda WooCommerce real alojada en AWS (la demo cita la transacción de Pey `01M92PZ66DHJRFA59RBTNSW1JB`). 33 pruebas automatizadas (12 de integración se omiten sin DynamoDB Local). Stack en AWS: `codi-gateway-woo`, `us-east-1`, `UPDATE_COMPLETE`. La tienda de la demo (WordPress 6.7, WooCommerce 9.8.5, MySQL 8.4 en Docker sobre EC2 + CloudFront) **no expone** su administrador ni su checkout a internet; la página muestra capturas.

**URL de la demo:** https://codi-woo-prueba.vercel.app (descarga el ZIP instalable con su SHA-256 y genera un cobro real de $0.01).

---

## 9. Textos de entrega

`Bounties/textos-entrega-pey-build.md` contiene los textos para pegar en el Portal (descripción ≤ 500 palabras, instrucciones de prueba ≤ 1000, declaración de componentes de terceros), en español. Cada entregable declara: «Para este proyecto se usaron herramientas de inteligencia artificial como apoyo en el código, el diseño y la documentación». Para **Pasele Web** todavía hay que **redactar y pegar** su propia descripción, instrucciones de prueba, video (≤ 3 min) y demo pública en el Portal: el repo tiene el checklist (`Docs/docs/entrega-hackaton.md`) pero **no** se ha verificado qué se ha entregado ya en pey.build. **Pregúntale a Víctor** el estado real de la postulación y de cada entrega antes de asumir nada.

---

## 10. Reglas de trabajo que Víctor ha fijado (cúmplelas)

1. **Sin mocks en el producto.** Si una función está en la app, debe ser real de punta a punta. Nada de etiquetas «DEMO/MOCK/Simulado» ni datos inventados en la interfaz de cliente. Los dobles de prueba solo viven en `tests/`. Cualquier hueco se reporta **honestamente al usuario en el chat**, nunca se esconde.
2. **Páginas web** (demos incluidas): servidas por **Vercel**; **Server Actions de Next.js como proxy** para que URLs y llaves de backend jamás lleguen al navegador; pasan por la revisión de seguridad web/API (Zero Trust, BFF, `__Host-`, CSRF, CSP, sin tokens en `localStorage`) y por la de **UI/UX empresarial** (tokens, WCAG 2.2 AA, sin estética «vibecoded»).
3. **Commits y PR sin ninguna atribución de IA** (nada de `Co-Authored-By` ni «Generated with»), aunque la herramienta sugiera lo contrario. Se reescribió el historial el 7 dic 2026 para quitar la atribución de IA.
4. **Confirmar antes** de: desplegar, escribir en la base de datos de producción, crear cobros reales, enviar mensajes o publicar contenido.
5. **Revisar pendientes antes de cada commit/push:** PRs de dependencias abiertos, alertas de seguridad, `npm ls` sin errores, CI y conflictos. Las dependencias nuevas deben tener **al menos 2 semanas** (en el proyecto hay `min-release-age=7` días en npm), salvo un arreglo de seguridad que solo exista en una versión nueva (decirlo). Nunca `npm audit fix --force`.
6. **Vercel:** usar siempre `--scope victor-altamiranos-projects`. Tras bajar variables de producción a un archivo temporal, **borrar el archivo**.
7. **Cuenta de pruebas de Pey:** solo $0.01; pedir permiso antes de crear cobros reales.
8. Nunca tocar el puerto **COM5**. La Core2 es **COM12**.
9. Memoria de conocimiento compartida entre agentes: `C:\Users\VAI\Knowledge\` (Obsidian). Consultarla ante un problema real y escribir ahí lo aprendido (sin secretos).

---

## 11. Cómo correr y verificar

```bash
cd App
cp .env.example .env          # llena los valores (ver sección 14)
docker compose up -d db
npm install
npx prisma db push
npm run db:seed               # ¡BORRA los datos! crea la caja y sus 2 demos
npm run dev                   # http://localhost:3456
```

| Script | Qué hace |
| --- | --- |
| `npm test` | Pruebas de cobro, apertura, rostros y entregas (esquema temporal en la base local; no llama a AWS ni a Pey). Estado actual: **23 pasan, 0 fallan** |
| `npm run lint` | ESLint |
| `npm run build` | Build de producción + TypeScript |
| `npm run db:push` | Aplica el esquema Prisma |

Firmware: ver la sección 6.4 y `Firmware/caja-core2/README.md`. Bounties: `python -m unittest discover -s tests -p "test_*.py"` dentro de cada carpeta (necesitan Docker/DynamoDB Local para las de integración).

Para el webhook de Pey en local hace falta una URL pública con HTTPS (por ejemplo `cloudflared tunnel --url http://127.0.0.1:3456`) registrada como `https://<dominio>/api/webhooks/pey`.

---

## 12. Estado al 11 dic 2026 y lo que sigue

**Hecho y en producción**
- Pasele Web en `https://pasele-six.vercel.app` con los tres demos, rostro registrado de Víctor, entrega rápida, festejo «¡Pásale!», nombre verificado y acceso de operador funcionando.
- Los dos bounties desplegados en AWS y con demo pública y pagos reales comprobados.
- Firmware 0.2.15 en la caja (OTA, batería en pantalla, botones directos del chip táctil, servo sin pulsos erráticos conocidos, arranque a 45° sostenido 3 s).

**Pendiente / abierto**
1. **Confirmar con el usuario** que 0.2.15 elimina los brincos al encender y en los 5 toques, con la batería al 100 %. **No se ha visto en el hardware.**
2. **Resistencia de 10 kΩ** (señal→GND) para el flotamiento en arranque en frío, y/o **fuente de 5 V aparte** para el servo si la Core2 sigue apagándose. Recomendación abierta.
3. **Corregir las fechas** en `Docs/docs/hackaton-mexico-2026.md`, `Docs/docs/entrega-hackaton.md` y `Bounties/README.md` (15 dic para postulación y entrega; 19 dic resultados) — Víctor no respondió a la oferta.
4. **Verificar en pey.build** el estado de la postulación y de las entregas de los **tres** proyectos, y completar lo que falte antes del **15 dic 23:59 CDMX**: descripción, video ≤ 3 min, demo pública, instrucciones de prueba, declaración de terceros y lista de integrantes. No cambiar integrantes ni sustituir proyectos tras el cierre de postulación; evitar cambios sustanciales en las demos vivas tras la entrega.
5. **Prueba de punta a punta de la caja con pago real** (aviso por MQTT, servo, tiempos): no está hecha.
6. Mejoras conocidas, no urgentes: prueba de vida facial (Rekognition Face Liveness), sensor de tapa cerrada, cifrado de flash en la caja, firma del binario OTA, límite de frecuencia en memoria por instancia en Vercel (hoy complementado por límites en base de datos).
7. Un cabo suelto con aviso al usuario: la entrega rápida cobra **$0.01** y exige rostro siempre; no se ha comprobado con la cara real de Víctor en producción.

---

## 13. Glosario

- **CoDi:** Cobro Digital de Banxico; pagos por QR/enlace entre cuentas bancarias mexicanas.
- **Pey:** API que expone CoDi (https://docs.pey.mx/).
- **Standard Webhooks:** formato de firma para webhooks (`webhook-id`, `webhook-timestamp`, `webhook-signature`, HMAC-SHA256, secreto `whsec_…`).
- **BYO:** *Bring Your Own* infraestructura; cada comercio despliega en su propia cuenta de AWS.
- **CDK:** AWS Cloud Development Kit (infraestructura como código).
- **HPOS:** High-Performance Order Storage de WooCommerce.
- **OTA:** actualización de firmware por aire (Wi-Fi).
- **LEDC:** periférico PWM del ESP32 que genera la señal del servo.
- **BFF / Server Actions:** el servidor de la propia app hace de intermediario para que las llaves nunca lleguen al navegador.
- **Representante:** la persona del equipo que entrega el proyecto y cobra premios.

---

## 14. Secretos y datos sensibles: qué existe y dónde vive (sin valores)

| Qué | Dónde vive | Nota |
| --- | --- | --- |
| `PEY_API_KEY`, `PEY_WEBHOOK_SECRET` | Variables de entorno del servidor (Vercel / `App/.env`) y Secrets Manager de cada bounty | Nunca en el cliente ni en git |
| `OPERATOR_PASSWORD` | Vercel (producción, marcada sensible) y `App/.env` | Mínimo 12 caracteres; el 10 dic se igualó producción con la local |
| `DEVICE_SECRET` | Servidor y `Firmware/caja-core2/include/secrets.h` | Formato `whsec_<base64>` |
| `OTA_PASSWORD` | `Firmware/caja-core2/include/secrets.h` | Mínimo 16 caracteres; se rotó una vez porque una vez se imprimió por error |
| Wi-Fi, endpoint y certificado de AWS IoT | `secrets.h` y `certs/` (ambos en `.gitignore`) | No imprimir |
| `REKOGNITION_*`, `IOT_*` | Variables de entorno del servidor | Usuarios de IAM con permisos mínimos |
| `DATABASE_URL` | Vercel / `App/.env` | Neon en producción; Postgres en Docker (puerto 5433) en local |

Antes de publicar cualquier cosa revisa `git diff --cached` y busca estas cadenas. Si algún secreto se llegara a mostrar, trátalo como comprometido y **rótalo**.

---

## 15. Cómo trabajar con Víctor

- Escribe en **español**, frases claras y concretas; suele leer desde el celular, así que respuestas cortas y sin tecnicismos innecesarios.
- Dile **siempre la verdad** sobre lo que no probaste (por ejemplo: «la compilación terminó bien pero no vi moverse el servo»). Distingue entre lo comprobado y lo supuesto.
- Pide confirmación antes de acciones que afectan producción, dinero, publicaciones o envíos.
- Cuando algo no se puede resolver por software, dilo (por ejemplo el arranque en frío del servo) y propón la solución de hardware.
- Hace pruebas físicas él mismo y reporta con frases cortas («brinca», «se apaga»): pregunta por el detalle que falte (¿batería cargada?, ¿arranque en frío o reinicio?) en lugar de suponer.
