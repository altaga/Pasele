# Pasele

<p align="center"><img src="./Docs/brand/pasele-banner.png" alt="Pasele. Paga y pásale. Tu pago CoDi es la llave." width="100%"></p>

**Pasele convierte un pago CoDi en una llave.** Escaneas el QR, pagas desde la app de tu banco y la caja se abre. Sin efectivo, sin tarjeta y sin prestarle la llave a nadie.

¿Adentro hay algo de valor? Pasele reconoce primero a la persona autorizada y hasta entonces le cobra.

<p align="center">
  <a href="https://pasele-six.vercel.app"><b>Abrir Pasele</b></a> &nbsp;·&nbsp;
  <a href="#demo-lo-que-corre-de-verdad">Ver pantallas</a> &nbsp;·&nbsp;
  <a href="#arquitectura">Cómo está hecho</a> &nbsp;·&nbsp;
  <a href="#los-bounties">Bounties</a>
</p>

<p align="center"><img src="./Docs/img/foto-caja-y-celular.jpg" alt="La caja transparente de Pasele con su M5Stack Core2 encendida y un celular con la app abierta al frente" width="100%"></p>
<p align="center"><sub>La caja real con su pantalla en «Esperando un pago» y el celular en la pantalla de inicio de Pasele.</sub></p>

## 🔗 Fast links

- **WEB APP (producción):** [pasele-six.vercel.app](https://pasele-six.vercel.app)
- **BOUNTY SHOPIFY:** [Demo en vivo](https://codi-shopify-prueba.vercel.app) · [Repositorio](https://github.com/altaga/codi-gateway-shopify) · [Arquitectura](https://github.com/altaga/codi-gateway-shopify/blob/main/docs/arquitectura.md) · [Prueba](https://github.com/altaga/codi-gateway-shopify/blob/main/docs/prueba.md) · [Privacidad](https://github.com/altaga/codi-gateway-shopify/blob/main/docs/acuerdo-privacidad.md)
- **BOUNTY WOOCOMMERCE:** [Demo en vivo](https://codi-woo-prueba.vercel.app) · [Repositorio](https://github.com/altaga/codi-gateway-woocommerce) · [Arquitectura](https://github.com/altaga/codi-gateway-woocommerce/blob/main/docs/arquitectura.md) · [Prueba](https://github.com/altaga/codi-gateway-woocommerce/blob/main/docs/prueba.md) · [Plugin](https://github.com/altaga/codi-gateway-woocommerce/tree/main/plugin/codi-gateway-woo)
- **ENTREGA DE LOS BOUNTIES:** Textos para pey.build: [Shopify](https://github.com/altaga/codi-gateway-shopify/blob/main/docs/entrega-pey-build.md) · [WooCommerce](https://github.com/altaga/codi-gateway-woocommerce/blob/main/docs/entrega-pey-build.md) · Evidencia de producción: [Shopify](https://github.com/altaga/codi-gateway-shopify/blob/main/docs/evidencia-produccion.md) · [WooCommerce](https://github.com/altaga/codi-gateway-woocommerce/blob/main/docs/evidencia-produccion.md)
- **CÓDIGO:** [`App/`](./App/) · [`Firmware/caja-core2/`](./Firmware/caja-core2/) · [Shopify](https://github.com/altaga/codi-gateway-shopify) · [WooCommerce](https://github.com/altaga/codi-gateway-woocommerce)
- **VERIFICA CADA AFIRMACIÓN:** [salta a la tabla de evidencia](#qué-funciona-hoy)
- **PARA AGENTES:** [AGENTS.md](./AGENTS.md) · [contexto completo](./Docs/docs/contexto-para-agentes.md)

Cada enlace de demo abre una aplicación real desplegada, no una maqueta. Debajo está el resumen de lo que hace el sistema y por qué está armado así.

## Pasele en 30 segundos

Pagar con CoDi es rápido, pero abrir algo físico exige confianza: ¿quién pagó, y es la persona correcta? Pasele separa los dos casos. Para cosas cotidianas basta el pago. Para algo valioso, el sistema pide primero el rostro de la persona autorizada y solo entonces genera el cobro.

```mermaid
flowchart LR
  A(["📱 Abres la caja<br/>desde el celular"]) --> B{"¿Protege algo<br/>valioso?"}
  B -- "No" --> D
  B -- "Sí" --> C["🙂 Confirmas tu rostro<br/><i>Amazon Rekognition</i>"]
  C -- "coincide" --> D["💳 Pagas con CoDi<br/><i>QR de Pey</i>"]
  C -- "no coincide" --> X(["⛔ No se genera<br/>ningún cobro"])
  D --> E["🔔 Pey confirma<br/><i>webhook firmado</i>"]
  E --> F["🧠 Pasele valida<br/><i>firma y monto exacto</i>"]
  F --> G(["📦 La caja se abre<br/><i>una sola vez</i>"])

  classDef start fill:#0cc4c6,stroke:#06343a,stroke-width:2px,color:#03282d,font-weight:bold
  classDef step fill:#e6f8f8,stroke:#0cc4c6,stroke-width:2px,color:#03282d
  classDef gate fill:#ffd23f,stroke:#06343a,stroke-width:2px,color:#03282d,font-weight:bold
  classDef stop fill:#fde4e4,stroke:#c2410c,stroke-width:2px,color:#7c2d12
  classDef done fill:#06343a,stroke:#0cc4c6,stroke-width:3px,color:#ffffff,font-weight:bold
  class A start
  class C,D,E,F step
  class B gate
  class X stop
  class G done
  linkStyle default stroke:#0cc4c6,stroke-width:2px
```

**Prueba de un minuto.** Después de leer esto deberías poder decir: *"el pago confirmado y, si la caja lo exige, un rostro que coincide abren la caja, y la decisión siempre la toma el servidor"*. No deberías decir: *"la caja decide si abrir"* ni *"el celular confirma el pago"*.

## Demo: lo que corre de verdad

Estas capturas y fotos son de la aplicación y el equipo reales, no renders ni diseños.

<table>
  <tr>
    <td align="center"><img src="./Docs/img/web-inicio-movil.png" alt="Pantalla de inicio de Pasele en el celular" width="230"><br><sub><b>Inicio</b>: dos cajas y contra entrega</sub></td>
    <td align="center"><img src="./Docs/img/kiosko-caja-pago.png" alt="Caja de solo pago: paga con CoDi" width="230"><br><sub><b>Caja de solo pago</b>: $0.01 con CoDi</sub></td>
    <td align="center"><img src="./Docs/img/kiosko-caja-valiosa.png" alt="Caja valiosa: primero rostro, después CoDi" width="230"><br><sub><b>Caja valiosa</b>: rostro y después pago</sub></td>
  </tr>
</table>

### Un pago real, paso a paso

Cuadros tomados de grabaciones de pantalla en producción ([pasele-six.vercel.app](https://pasele-six.vercel.app)), con cobros CoDi de $0.01.

<table>
  <tr>
    <td align="center"><img src="./Docs/img/pago-rostro-consentimiento.png" alt="Consentimiento antes de verificar el rostro" width="210"><br><sub><b>Caja valiosa</b>: primero el consentimiento</sub></td>
    <td align="center"><img src="./Docs/img/pago-1-qr.png" alt="QR CoDi esperando el pago" width="210"><br><sub><b>1.</b> Escaneas el QR</sub></td>
    <td align="center"><img src="./Docs/img/pago-2-recibido.png" alt="Pago recibido, abriendo la caja" width="210"><br><sub><b>2.</b> Pago recibido</sub></td>
    <td align="center"><img src="./Docs/img/pago-3-pasale.png" alt="Pantalla Pásale: la caja está abierta" width="210"><br><sub><b>3.</b> ¡Pásale!</sub></td>
  </tr>
</table>

En la caja valiosa el sistema no genera ningún cobro hasta que el rostro de la persona autorizada coincide. El operador es quien la registra, como se ve más abajo.

## Por qué importa

Una apertura pagada tiene dos riesgos distintos: que el dinero no llegue y que lo abra quien no debe. Los cobros por QR resuelven el primero; para el segundo normalmente se agrega un candado aparte, que cuesta fricción. Pasele hace que la fricción dependa del valor de lo protegido: ninguna para lo cotidiano, un rostro para lo valioso.

<p align="center"><img src="./Docs/img/foto-app-bandera.jpg" alt="Una mano sostiene un celular con Pasele abierto frente a la bandera de México" width="100%"></p>
<p align="center"><sub>Pasele abierto en el celular, desde <a href="https://pasele-six.vercel.app">pasele-six.vercel.app</a>.</sub></p>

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

### La caja simulada

La página principal trae una caja virtual para probar el equipo sin tenerlo enfrente: dibuja la pantalla del firmware, mueve el servo de 35° a 12° y se abre cuando se confirma un pago real de $0.01.

- Es un dispositivo aparte (`dev_simulador`) con su propio casillero, así que no le quita aperturas a la caja física.
- Hace la misma consulta firmada que el firmware. La firma la pone el servidor: el navegador nunca ve `DEVICE_SECRET` ni certificados de AWS.
- El aviso por AWS IoT no se simula: consulta cada 3 s, como el equipo cuando no tiene MQTT.

<p align="center"><img src="./Docs/img/web-simulador.png" alt="Simulador de la caja en la página principal, abierto tras un pago" width="230"></p>

## La caja física (`Firmware/caja-core2/`)

Una **M5Stack Core2** mueve un servo que abre la tapa. El firmware, escrito con PlatformIO, valida los certificados de AWS y de Pasele (nunca desactiva la verificación TLS) y solo lleva el servo a dos posiciones: abierta a 12° y cerrada a 35°, de grado en grado para no jalar picos de corriente.

La caja se entera de un pago por AWS IoT (MQTT sobre TLS), pero ese aviso **no abre nada**: solo hace que consulte ya. La consulta es un `POST` firmado con Standard Webhooks; si hay una apertura pagada, Pasele la entrega una vez. Si MQTT se cae, la caja consulta cada 3 segundos. El firmware se actualiza por Wi-Fi con contraseña, así que no hay que desarmarla.

<table>
  <tr>
    <td align="center"><img src="./Docs/img/foto-caja-pago-qr.jpg" alt="Celular con el QR CoDi de $0.01 frente a la caja con la Core2 esperando el pago" width="420"><br><sub><b>El cobro</b>: QR CoDi en el celular, la caja espera</sub></td>
    <td align="center"><img src="./Docs/img/foto-caja-arriba.jpg" alt="La caja vista desde arriba con la Core2 y el cableado del servo" width="420"><br><sub><b>El equipo</b>: Core2 y servo en la caja transparente</sub></td>
  </tr>
</table>

> [!NOTE]
> La historia completa del servo (por qué antes brincaba al encender y qué se cambió en cada versión) está en el [README del firmware](./Firmware/caja-core2/README.md).

### Retrofit: un locker que ya existe

No hace falta comprar la caja. A un locker metálico normal se le monta la Core2 por fuera y, por dentro, un módulo con un relevador de 3.3 V que conmuta 12 V hacia una cerradura de solenoide. Es el mismo sistema y la misma consulta firmada; solo cambia que la señal es `HIGH` para abrir y `LOW` para cerrar.

<p align="center"><img src="./Docs/img/retrofit-demo.gif" alt="El retrofit funcionando en un locker real" width="420"></p>
<p align="center"><sub>El retrofit funcionando en un locker real.</sub></p>

<table>
  <tr>
    <td align="center"><img src="./Docs/img/retrofit-locker-pagada.jpg" alt="Core2 en la puerta de un locker mostrando Pagada" width="420"><br><sub><b>Por fuera</b>: la Core2 confirma el pago</sub></td>
    <td align="center"><img src="./Docs/img/retrofit-modulo-interior.jpg" alt="Módulo blanco con relevador dentro de la puerta del locker" width="420"><br><sub><b>Por dentro</b>: relevador y cerradura de 12 V</sub></td>
  </tr>
</table>

| Pieza | Dónde va | Función |
| --- | --- | --- |
| M5Stack Core2 | Por fuera de la puerta | Muestra el estado y consulta a Pasele |
| Módulo blanco con relevador de 3.3 V | Por dentro de la puerta | La señal de la Core2 conmuta los 12 V |
| Cerradura de solenoide de 12 V | En el borde de la puerta | Libera la puerta |
| Fuente de 12 V | Dentro del locker | Alimenta la cerradura |

```mermaid
flowchart LR
  P["Pasele"] -->|apertura firmada, una vez| C["M5Stack Core2"]
  C -->|"GPIO 33: HIGH abre, LOW cierra"| R["Relevador 3.3 V"]
  F["12 V"] --> R
  R --> S["Cerradura solenoide"]
```

El firmware es el mismo, con el entorno `caja-digital` ([`lock_digital.cpp`](./Firmware/caja-core2/src/lock_digital.cpp)). La identidad, la consulta firmada y el aviso por AWS IoT no cambian.

```powershell
& "$env:USERPROFILE\.platformio\penv\Scripts\pio.exe" run -d Firmware/caja-core2 -e caja-digital -t upload --upload-port COMxx
```

> [!WARNING]
> La señal se queda en `HIGH` hasta que alguien toca el botón central. Muchas cerraduras de solenoide son de uso intermitente y se calientan si quedan energizadas: revisa la hoja de datos de la tuya y cierra en cuanto abra. Los 12 V van solo al relevador y a la cerradura, nunca a la Core2, y la bobina necesita un diodo de protección.

## Hardware y conexiones

| Hardware | Se usa en | Función |
| --- | --- | --- |
| M5Stack Core2 (ESP32, pantalla táctil de 320×240) | Caja y retrofit | Muestra el estado, consulta a Pasele y manda la señal |
| Servo | Caja | Mueve el seguro: 12° abierta, 35° cerrada |
| Fuente de 5 V | Caja | Alimenta el servo |
| Caja transparente | Caja | El contenedor |
| Módulo de relevador de 3.3 V, en carcasa blanca | Retrofit | Conmuta los 12 V |
| Cerradura de solenoide de 12 V | Retrofit | Libera la puerta del locker |
| Fuente de 12 V | Retrofit | Alimenta la cerradura |
| Celular con la PWA | Ambos | Muestra el QR CoDi y verifica el rostro |

### Todo el sistema

```mermaid
flowchart LR
  Cel["📱 Celular (PWA)"] -->|HTTPS| Web["Pasele Web"]
  Banco["App del banco"] -->|CoDi| Pey["Pey"]
  Pey -->|webhook firmado| Web
  Web -->|aviso| IoT["AWS IoT"]
  IoT -->|MQTT / TLS por Wi-Fi| Caja["Core2 · caja"]
  IoT -->|MQTT / TLS por Wi-Fi| Locker["Core2 · retrofit"]
  Caja -->|consulta firmada HTTPS| Web
  Locker -->|consulta firmada HTTPS| Web
  Caja -->|PWM| Servo["Servo"]
  Locker -->|HIGH / LOW| Rele["Relevador"]
  Rele -->|12 V| Sol["Solenoide"]
```

### Caja con servo

```mermaid
flowchart LR
  C["M5Stack Core2<br/>Port A"] -->|"GPIO 33 · señal (amarillo)"| S["Servo"]
  C ---|"GND común"| S
  F["Fuente 5 V"] -->|"+5 V (rojo)"| S
  F ---|"GND"| C
```

### Retrofit con solenoide

```mermaid
flowchart LR
  C["M5Stack Core2<br/>Port A"] -->|"GPIO 33 → IN"| R["Relevador 3.3 V"]
  C ---|"alimentación y GND del módulo"| R
  F["Fuente 12 V"] -->|"+12 V → COM"| R
  R -->|"NO → +"| S["Solenoide 12 V"]
  S -->|"− → GND 12 V"| F
```

## Qué funciona hoy

Cada fila indica dónde se puede revisar la evidencia.

| Capacidad | Estado | Evidencia |
| --- | --- | --- |
| Cobro CoDi de $0.01 y webhook firmado | **verificado** en pruebas automatizadas | [`App/tests/access.test.ts`](./App/tests/access.test.ts) |
| Pago real de $0.01 en producción: QR, pago recibido y caja abierta en la app | **verificado** en grabación de pantalla | [capturas](#un-pago-real-paso-a-paso) |
| Rostro (registro, comparación, borrado) | **verificado** | [`App/tests/face.test.ts`](./App/tests/face.test.ts) |
| Entrega rápida con rostro registrado | **verificado** en pruebas y en la aplicación | commit `6099ec1` |
| Firmware 0.2.15 compila y se sube por OTA | **verificado** | [`Firmware/caja-core2/`](./Firmware/caja-core2/) |

Los 27 tests de `App/` pasan; no llaman a AWS ni a Pey.

## Los bounties

Hay dos proyectos que compiten aparte, cada uno en su propio repositorio, y **no comparten código, marca ni funcionalidad** con Pasele Web ni entre sí: un gateway de CoDi para Shopify y otro para WooCommerce. Ambos usan AWS CDK, Lambda con Python 3.12 y DynamoDB, y cobraron con CoDi real en producción.

<table>
  <tr>
    <td align="center"><img src="https://raw.githubusercontent.com/altaga/codi-gateway-shopify/main/docs/img/demo-pedido-pagado.png" alt="Demo de Shopify con un pedido pagado" width="380"><br><sub><b>Shopify</b>: pedido pagado, con su transacción de Pey</sub></td>
    <td align="center"><img src="https://raw.githubusercontent.com/altaga/codi-gateway-woocommerce/main/docs/img/demo-pagos.png" alt="Demo de WooCommerce con pagos" width="380"><br><sub><b>WooCommerce</b>: pagos del plugin <code>codi-gateway-woo</code> 1.3.0</sub></td>
  </tr>
</table>

Los documentos de cada bounty están en la tabla siguiente: el README con la visión general, la arquitectura, la prueba que se hizo en producción y lo demás que pide la entrega.

| Documento | Shopify | WooCommerce |
| --- | --- | --- |
| **Demo en vivo** | [codi-shopify-prueba.vercel.app](https://codi-shopify-prueba.vercel.app) | [codi-woo-prueba.vercel.app](https://codi-woo-prueba.vercel.app) |
| **Repositorio** | [codi-gateway-shopify](https://github.com/altaga/codi-gateway-shopify) | [codi-gateway-woocommerce](https://github.com/altaga/codi-gateway-woocommerce) |
| **Arquitectura** | [arquitectura.md](https://github.com/altaga/codi-gateway-shopify/blob/main/docs/arquitectura.md) | [arquitectura.md](https://github.com/altaga/codi-gateway-woocommerce/blob/main/docs/arquitectura.md) |
| **Prueba en producción** | [prueba.md](https://github.com/altaga/codi-gateway-shopify/blob/main/docs/prueba.md) | [prueba.md](https://github.com/altaga/codi-gateway-woocommerce/blob/main/docs/prueba.md) |
| **Privacidad** | [acuerdo-privacidad.md](https://github.com/altaga/codi-gateway-shopify/blob/main/docs/acuerdo-privacidad.md) | — |
| **Plugin** | — | [readme.txt](https://github.com/altaga/codi-gateway-woocommerce/blob/main/plugin/codi-gateway-woo/readme.txt) |

Cada bounty vive en su propio repositorio, con su README y su `AGENTS.md`. Los textos de entrega para pey.build están en `docs/entrega-pey-build.md` y la evidencia de producción en `docs/evidencia-produccion.md` de cada uno.

## Documentación

| Documento | Para qué |
| --- | --- |
| [Reglas, fechas y premios](./Docs/docs/hackaton-mexico-2026.md) | Qué pide el hackatón y cuándo cierra |
| [Arquitectura](./Docs/docs/arquitectura.md) | Modelo de datos, estados y permisos |
| [Integración con Pey](./Docs/docs/integracion-pey.md) | QR CoDi y webhooks |
| [Rekognition](./Docs/docs/rekognition.md) | Privacidad y permisos mínimos |
| [Contrato de la caja](./Docs/docs/iot-caja.md) | Lo que el firmware debe cumplir |
| [Terceros y dependencias](./Docs/docs/componentes-terceros.md) | Qué se reutilizó y con qué licencia |

Los documentos de entrega ([checklist](./Docs/docs/entrega-hackaton.md)) y de seguridad de dependencias ([alertas resueltas](./Docs/docs/dependencias-seguridad.md)) también viven en `Docs/docs/`.

## Divulgación

Se usaron herramientas de inteligencia artificial como apoyo en el código, el diseño y la documentación. Pasele no es un producto bancario oficial y no tiene relación con Pey más allá de usar su API pública durante el hackatón.

---

*Pasele. Paga y pásale.*
