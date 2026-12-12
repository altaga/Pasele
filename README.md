# Pasele — acceso con CoDi, cara solo si importa

<p align="center"><img src="./Docs/brand/pasele-banner.png" alt="Pasele: paga con CoDi, cara solo si importa" width="720"></p>

> [!IMPORTANT]
> **Proyecto de Hackatón México 2026. No es un producto bancario oficial.** Los cobros usan el API de [Pey](https://docs.pey.mx/) y las pruebas se hacen con montos de **$0.01 MXN**. La verificación facial **no** incluye prueba de vida todavía (ver [límites](#límites-honestos)).

**Pasele abre una caja, un casillero o una entrega cuando el pago CoDi se confirma. Si lo que protege es valioso, antes confirma tu rostro.** Humanos: este README. Agentes de IA: lee [AGENTS.md](./AGENTS.md).

## 🔗 Fast links

- **WEB APP (producción):** [pasele-six.vercel.app](https://pasele-six.vercel.app)
- **DEMO SHOPIFY (bounty):** [codi-shopify-prueba.vercel.app](https://codi-shopify-prueba.vercel.app)
- **DEMO WOOCOMMERCE (bounty):** [codi-woo-prueba.vercel.app](https://codi-woo-prueba.vercel.app)
- **CÓDIGO:** [`App/`](./App/) · [`Firmware/caja-core2/`](./Firmware/caja-core2/) · [`Bounties/`](./Bounties/)
- **VERIFICA CADA AFIRMACIÓN:** [salta a la tabla de evidencia](#qué-funciona-hoy)
- **PARA AGENTES:** [AGENTS.md](./AGENTS.md) · [contexto completo](./Docs/docs/contexto-para-agentes.md)

Cada enlace de demo abre una aplicación real desplegada, no una maqueta. Debajo está el resumen de lo que hace el sistema y por qué está armado así.

## Pasele en 30 segundos

Pagar con CoDi es rápido, pero abrir algo físico exige confianza: ¿quién pagó, y es la persona correcta? Pasele separa los dos casos. Para cosas cotidianas basta el pago. Para algo valioso, el sistema pide primero el rostro de la persona autorizada y solo entonces genera el cobro.

```text
Celular ─► (si hace falta) rostro ─► QR CoDi ─► pago confirmado por Pey ─► Pasele ─► caja abre
              Rekognition             Pey          webhook firmado       decide      servo
```

**Prueba de un minuto.** Después de leer esto deberías poder decir: *"el pago confirmado y, si la caja lo exige, un rostro que coincide abren la caja, y la decisión siempre la toma el servidor"*. No deberías decir: *"la caja decide si abrir"* ni *"el celular confirma el pago"*.

## Demo: lo que corre de verdad

Estas capturas son de la aplicación real corriendo (no son renders ni diseños). Se tomaron sin pagar ningún cobro y sin datos de personas; por eso las cajas aparecen sin una persona autorizada registrada.

<table>
  <tr>
    <td align="center"><img src="./Docs/img/web-inicio-movil.png" alt="Pantalla de inicio de Pasele en el celular" width="230"><br><sub><b>Inicio</b>: dos cajas y contra entrega</sub></td>
    <td align="center"><img src="./Docs/img/kiosko-caja-pago.png" alt="Caja de solo pago: paga con CoDi" width="230"><br><sub><b>Caja de solo pago</b>: $0.01 con CoDi</sub></td>
    <td align="center"><img src="./Docs/img/kiosko-caja-valiosa.png" alt="Caja valiosa: primero rostro, después CoDi" width="230"><br><sub><b>Caja valiosa</b>: rostro y después pago</sub></td>
  </tr>
</table>

La caja de la derecha muestra el aviso real que da el sistema cuando nadie ha registrado todavía a la persona autorizada: sin ella no se genera ningún cobro. El operador es quien la registra, como se ve más abajo.

## Por qué importa

Una apertura pagada tiene dos riesgos distintos: que el dinero no llegue y que lo abra quien no debe. Los cobros por QR resuelven el primero; para el segundo normalmente se agrega un candado aparte, que cuesta fricción. Pasele hace que la fricción dependa del valor de lo protegido: ninguna para lo cotidiano, un rostro para lo valioso.

En contra entrega pasa algo parecido: el repartidor cobra en la puerta, y desde un monto configurable el sistema confirma primero la cara de quien recibe. **Una sola regla, tres usos.**

## Arquitectura

El servidor de Pasele es la única autoridad. El celular junto a la caja solo muestra pantallas, y la caja solo obedece una apertura que Pasele le entrega tras una consulta firmada.

```mermaid
flowchart LR
  subgraph Cel["Celular (PWA)"]
    K["Quiosco /kiosko"]
  end
  subgraph Pasele["Pasele Web · Next.js en Vercel"]
    API["Rutas /api"]
    DB[("PostgreSQL<br/>Prisma")]
  end
  Pey["Pey · CoDi QR"]
  Rek["Amazon Rekognition"]
  IoT["AWS IoT<br/>MQTT"]
  Caja["Caja<br/>M5Stack Core2 + servo"]
  K -->|cobro y rostro| API
  API --- DB
  API -->|crear QR| Pey
  Pey -->|webhook firmado| API
  API -->|comparar rostro| Rek
  API -->|aviso| IoT
  IoT --> Caja
  Caja -->|consulta firmada| API
```

El diagrama sigue el orden real de un pago: el quiosco pide el cobro, Pey avisa por webhook firmado, y la caja se entera por MQTT pero nunca confía en ese aviso: consulta por HTTPS con una firma y recibe una apertura que se entrega **una sola vez**.

### Qué posee cada parte

| Parte | Hace | Nunca hace |
| --- | --- | --- |
| **Pasele Web** | Genera cobros, valida webhooks, compara rostros, decide aperturas | Abre nada por sí misma: solo entrega una orden |
| **Pey** | Cobra con CoDi y avisa con firma Standard Webhooks | Decide el acceso |
| **Rekognition** | Compara dos rostros desde el servidor | Corre en el celular ni deja rostros en el navegador |
| **Caja** | Mueve el servo tras una consulta firmada | Valida pagos ni abre por un aviso MQTT |

## Pasele Web (`App/`)

Aplicación Next.js 16 con TypeScript, Tailwind, PostgreSQL y Prisma. La parte de pago valida que el monto pagado sea **igual** al cobrado; si no, no abre y queda registrado en el historial.

Los tres demos comparten una máquina de estados: `locked → (awaiting_face) → awaiting_payment → unlocked → locked`. Cada estado distinto de `locked` en una caja tiene fecha límite, y un pago permite **una** apertura.

### El operador

Una persona operadora entra con contraseña (cookie `__Host-`, `HttpOnly`, `SameSite=Strict`) para registrar rostros autorizados, cerrar cajas a la fuerza y ver la actividad. Solo ella puede dar de alta a alguien.

<table>
  <tr>
    <td><img src="./Docs/img/ops-acceso.png" alt="Pantalla de acceso del operador" width="380"></td>
    <td><img src="./Docs/img/ops-operador.png" alt="Panel de operador con las dos cajas y sus acciones" width="380"></td>
  </tr>
</table>

A la izquierda, el acceso; a la derecha, el panel con las dos cajas, el registro de persona autorizada y "Borrar rostros". El borrado quita los rostros también de Amazon Rekognition, salvo los que otra caja todavía usa.

### Contra entrega y entrega rápida

El repartidor crea una entrega con pedido, quién recibe y monto. Para no fallar en la puerta existe **Entrega rápida**: con un clic crea una entrega de $0.01 reutilizando un rostro que el operador ya registró.

<p align="center"><img src="./Docs/img/entregas-operador.png" alt="Pantalla Contra entrega con el formulario Nueva entrega" width="640"></p>

Una entrega es un casillero lógico de tipo `delivery`: no tiene chapa, no vence después del pago y termina en `delivered` cuando el repartidor la confirma.

## La caja física (`Firmware/caja-core2/`)

Una **M5Stack Core2** mueve un servo que abre la tapa. El firmware, escrito con PlatformIO, valida los certificados de AWS y de Pasele (nunca desactiva la verificación TLS) y solo lleva el servo a dos posiciones: abierta a 12° y cerrada a 35°, de grado en grado para no jalar picos de corriente.

La caja se entera de un pago por AWS IoT (MQTT sobre TLS), pero ese aviso **no abre nada**: solo hace que consulte ya. La consulta es un `POST` firmado con Standard Webhooks; si hay una apertura pagada, Pasele la entrega una vez. Si MQTT se cae, la caja consulta cada 3 segundos. El firmware se actualiza por Wi-Fi con contraseña, así que no hay que desarmarla.

> [!NOTE]
> La historia completa del servo (por qué antes brincaba al encender y qué se cambió en cada versión) está en el [README del firmware](./Firmware/caja-core2/README.md).

## Qué funciona hoy

Esta tabla separa lo que está comprobado de lo que todavía no, con el lugar donde se puede revisar cada cosa.

| Capacidad | Estado | Evidencia |
| --- | --- | --- |
| Cobro CoDi de $0.01 y webhook firmado | **verificado** en pruebas automatizadas | [`App/tests/access.test.ts`](./App/tests/access.test.ts) |
| Pago real de punta a punta con la caja | **sin verificar** | pendiente de probar con la caja armada |
| Rostro (registro, comparación, borrado) | **verificado** | [`App/tests/face.test.ts`](./App/tests/face.test.ts) |
| Entrega rápida con rostro registrado | **verificado** en pruebas y en local; en producción solo se comprobó que ofrece a la persona registrada | commit `3a1730f` |
| Firmware 0.2.15 compila y se sube por OTA | **verificado** | [`Firmware/caja-core2/`](./Firmware/caja-core2/) |
| El servo al encender (45°, 3 s) | **sin verificar** en la caja | pendiente de observar |
| Prueba de vida facial | **planeado** | siguiente paso: Rekognition Face Liveness |

Los 23 tests de `App/` pasan; no llaman a AWS ni a Pey. La tabla anterior mezcla lo comprobado con lo pendiente a propósito: no afirmamos nada que el repo no pueda respaldar.

### Límites honestos

- **Sin prueba de vida:** Rekognition compara rostros, pero no distingue una cara real de una foto de esa cara.
- **Entregas:** la cara de quien recibe se compara con la foto tomada al crear el pedido; no se valida una credencial oficial.
- **Límite de peticiones:** vive en memoria de cada instancia de Vercel, así que es una barrera parcial. El cobro y la apertura están protegidos en la base de datos, no en ese límite.

## Los bounties

El repositorio incluye dos proyectos que compiten aparte y **no comparten código, marca ni funcionalidad** con Pasele Web ni entre sí: un gateway de CoDi para Shopify y otro para WooCommerce. Ambos usan AWS CDK, Lambda con Python 3.12 y DynamoDB, y cobraron con CoDi real en producción.

<table>
  <tr>
    <td align="center"><img src="./Bounties/shopify/docs/img/demo-pedido-pagado.png" alt="Demo de Shopify con un pedido pagado" width="380"><br><sub><b>Shopify</b>: pedido pagado, con su transacción de Pey</sub></td>
    <td align="center"><img src="./Bounties/wordpress/docs/img/demo-pagos.png" alt="Demo de WooCommerce con pagos" width="380"><br><sub><b>WooCommerce</b>: pagos del plugin <code>codi-gateway-woo</code> 1.3.0</sub></td>
  </tr>
</table>

Cada bounty tiene su README con la arquitectura, la evidencia de producción y sus pruebas: [Shopify](./Bounties/shopify/README.md) (46 pruebas) y [WooCommerce](./Bounties/wordpress/README.md) (33 pruebas). Un solo webhook de Pey reparte los avisos a los tres proyectos mediante [`Hook/`](./Hook/README.md), que es infraestructura propia y no se entrega.

## Documentación

| Documento | Para qué |
| --- | --- |
| [Reglas, fechas y premios](./Docs/docs/hackaton-mexico-2026.md) | Qué pide el hackatón y cuándo cierra |
| [Arquitectura](./Docs/docs/arquitectura.md) | Modelo de datos, estados y permisos |
| [Integración con Pey](./Docs/docs/integracion-pey.md) | QR CoDi y webhooks |
| [Rekognition](./Docs/docs/rekognition.md) | Privacidad, permisos mínimos y límites |
| [Contrato de la caja](./Docs/docs/iot-caja.md) | Lo que el firmware debe cumplir |
| [Terceros y dependencias](./Docs/docs/componentes-terceros.md) | Qué se reutilizó y con qué licencia |

Los documentos de entrega ([checklist](./Docs/docs/entrega-hackaton.md)) y de seguridad de dependencias ([alertas resueltas](./Docs/docs/dependencias-seguridad.md)) también viven en `Docs/docs/`.

## Divulgación

Se usaron herramientas de inteligencia artificial como apoyo en el código, el diseño y la documentación. Pasele no es un producto bancario oficial y no tiene relación con Pey más allá de usar su API pública durante el hackatón.

---

*Pasele — el pago abre; la cara solo si importa.*
