# Pasele

<p align="center"><img src="./Docs/brand/pasele-banner.png" alt="Pasele. Paga y pásale. Tu pago CoDi es la llave." width="100%"></p>

**Pasele convierte un pago CoDi en una llave.** Escaneas el QR, pagas desde la app de tu banco y la caja se abre. Sin efectivo, sin tarjeta y sin prestarle la llave a nadie.

¿Adentro hay algo de valor? Pasele reconoce primero a la persona autorizada y solo entonces le cobra.

<p align="center">
  <a href="https://pasele-six.vercel.app"><b>Abrir Pasele</b></a> &nbsp;·&nbsp;
  <a href="#cómo-usa-pasele-la-api-de-pey">Cómo usa Pey</a> &nbsp;·&nbsp;
  <a href="#arquitectura">Cómo está hecho</a>
</p>

<p align="center"><img src="./Docs/img/foto-caja-y-celular.jpg" alt="La caja transparente de Pasele con su M5Stack Core2 encendida y un celular con la app abierta al frente" width="100%"></p>
<p align="center"><sub>La caja real con su pantalla en «Esperando un pago» y el celular en la pantalla de inicio de Pasele.</sub></p>

> Humanos: este README. Agentes de IA: lean [AGENTS.md](./AGENTS.md).

## 🔗 Fast links

- **WEB APP (producción):** [pasele-six.vercel.app](https://pasele-six.vercel.app)
- **CÓDIGO:** [`App/`](./App/) · [`Firmware/caja-core2/`](./Firmware/caja-core2/)
- **INTEGRACIÓN CON PEY:** [`App/lib/pey/`](./App/lib/pey/) · [webhook](./App/app/api/webhooks/pey/route.ts)
- **VERIFICA CADA AFIRMACIÓN:** [tabla de evidencia](#qué-funciona-hoy)

Cada enlace de demo abre una aplicación real desplegada, no una maqueta. Debajo está lo que hace el sistema, cómo usa Pey y por qué está armado así.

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

**Prueba de un minuto.** Después de leer esto deberías poder decir: *"el pago confirmado por Pey y, si la caja lo exige, un rostro que coincide abren la caja, y la decisión siempre la toma el servidor"*. No deberías decir: *"la caja decide si abrir"* ni *"el celular confirma el pago"*.

## Demo: lo que corre de verdad

Estas capturas y fotos son de la aplicación y el equipo reales, no renders ni diseños. Hay tres usos: una caja de solo pago, una caja valiosa que pide rostro y el cobro contra entrega.

<table>
  <tr>
    <td align="center"><img src="./Docs/img/web-inicio-movil.png" alt="Pantalla de inicio de Pasele en el celular" width="230"><br><sub><b>Inicio</b>: dos cajas y contra entrega</sub></td>
    <td align="center"><img src="./Docs/img/kiosko-caja-pago.png" alt="Caja de solo pago: paga con CoDi" width="230"><br><sub><b>Caja de solo pago</b>: $0.01 con CoDi</sub></td>
    <td align="center"><img src="./Docs/img/kiosko-caja-valiosa.png" alt="Caja valiosa: primero rostro, después CoDi" width="230"><br><sub><b>Caja valiosa</b>: rostro y después pago</sub></td>
  </tr>
</table>

### Un pago real, paso a paso

Cuadros tomados de grabaciones de pantalla en producción ([pasele-six.vercel.app](https://pasele-six.vercel.app)), con cobros CoDi reales de $0.01 pagados desde una app bancaria.

<table>
  <tr>
    <td align="center"><img src="./Docs/img/pago-rostro-consentimiento.png" alt="Consentimiento antes de verificar el rostro" width="210"><br><sub><b>Caja valiosa</b>: primero el consentimiento</sub></td>
    <td align="center"><img src="./Docs/img/pago-1-qr.png" alt="QR CoDi esperando el pago" width="210"><br><sub><b>1.</b> Escaneas el QR de Pey</sub></td>
    <td align="center"><img src="./Docs/img/pago-2-recibido.png" alt="Pago recibido, abriendo la caja" width="210"><br><sub><b>2.</b> Pey confirma el pago</sub></td>
    <td align="center"><img src="./Docs/img/pago-3-pasale.png" alt="Pantalla Pásale: la caja está abierta" width="210"><br><sub><b>3.</b> ¡Pásale!</sub></td>
  </tr>
</table>

En la caja valiosa el sistema no genera ningún cobro hasta que el rostro de la persona autorizada coincide. El operador es quien la registra, como se ve más abajo.

## Por qué importa

Una apertura pagada tiene dos riesgos distintos: que el dinero no llegue y que lo abra quien no debe. Los cobros por QR resuelven el primero; para el segundo normalmente se agrega un candado aparte, que cuesta fricción. Pasele hace que la fricción dependa del valor de lo protegido: ninguna para lo cotidiano, un rostro para lo valioso.

<p align="center"><img src="./Docs/img/foto-app-bandera.jpg" alt="Una mano sostiene un celular con Pasele abierto frente a la bandera de México" width="100%"></p>
<p align="center"><sub>Pasele abierto en el celular, desde <a href="https://pasele-six.vercel.app">pasele-six.vercel.app</a>.</sub></p>

En contra entrega pasa algo parecido: el repartidor cobra en la puerta y, desde un monto configurable (MXN 1,000 por defecto), el sistema confirma primero la cara de quien recibe. **Una sola regla, tres usos.**

## Cómo usa Pasele la API de Pey

Pey es la pieza que mueve el dinero. Pasele nunca toca datos bancarios: pide un QR CoDi a Pey, la persona paga desde su banco y Pey avisa con un webhook firmado. Solo ese aviso, validado, autoriza una apertura.

```mermaid
sequenceDiagram
  participant C as Celular (PWA)
  participant P as Pasele Web
  participant Y as Pey
  participant B as App del banco
  C->>P: pedir cobro de la caja
  P->>Y: POST /codi/qr
  Y-->>P: QR CoDi
  P-->>C: muestra el QR
  B->>Y: paga con CoDi
  Y->>P: webhook codi.qr.payment_received (firmado)
  P->>P: valida firma, idempotencia y monto exacto
  P-->>C: ¡Pásale!
```

El diagrama termina en la validación: una firma correcta y un monto pagado igual al cobrado son lo único que habilita una apertura. Estas son las tres llamadas que Pasele hace con Pey:

| Llamada | Cuándo | Qué hace Pasele |
| --- | --- | --- |
| `POST /codi/qr` | Al pedir el cobro (en la caja valiosa, después del rostro) | Envía `amount`, `concept`, `expiration`, `numRef` y `metadata`; guarda el cobro como pendiente |
| Webhook `codi.qr.payment_received` | Cuando el banco confirma el pago | Verifica la firma Standard Webhooks, descarta repetidos y compara el monto |
| `GET /transaction/codi/qr/{id}` | Si el titular sigue esperando y el webhook no llegó | Consulta el QR (máximo una vez cada 15 s) y aplica el pago por el mismo camino |

Detalles que hacen el cobro confiable:

- **Monto exacto.** Si lo pagado no es igual a lo cobrado, no se abre nada y el intento queda en el historial.
- **Idempotencia.** Cada `transactionId` se procesa una sola vez, en la misma transacción de base de datos que aplica el pago. Un webhook repetido no abre dos veces.
- **Un pago, una apertura.** La apertura vence a los 5 minutos si la caja no la recoge.
- **Datos mínimos.** De la respuesta de conciliación solo se leen `id`, `status` y `amount`; la CLABE del pagador que viene en la metadata no se guarda.
- **Sin modo simulado.** Sin las llaves de Pey no se generan cobros: el servidor falla de forma explícita.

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
  IoT["AWS IoT Core<br/>MQTT"]
  Caja["Caja<br/>M5Stack Core2"]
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

### Qué hace cada parte

| Parte | Hace | Nunca hace |
| --- | --- | --- |
| **Pasele Web** | Genera cobros, valida webhooks, compara rostros, decide aperturas | Abre nada por sí misma: solo entrega una orden |
| **Pey** | Cobra con CoDi y avisa con firma Standard Webhooks | Decide el acceso |
| **Rekognition** | Compara dos rostros desde el servidor | Corre en el celular ni deja rostros en el navegador |
| **Caja** | Mueve el servo o el relevador tras una consulta firmada | Valida pagos ni abre por un aviso MQTT |

### Tecnología

Cada pieza se eligió para que la decisión de abrir viva en un solo lugar y se pueda auditar. La tabla resume el stack que está en el código.

| Capa | Tecnología |
| --- | --- |
| Pagos | **API de Pey (CoDi QR)** y webhooks [Standard Webhooks](https://www.standardwebhooks.com/) |
| Web | Next.js 16.4 (App Router, PWA), React 19.3, TypeScript, Tailwind CSS 4.3, en Vercel |
| Datos | PostgreSQL con Prisma 5.22 |
| Rostros | Amazon Rekognition (`IndexFaces`, `SearchFacesByImage`, `DeleteFaces`) |
| Aviso a la caja | AWS IoT Core, MQTT sobre TLS |
| Dispositivo | M5Stack Core2 (ESP32) con PlatformIO y Arduino, servo o relevador con cerradura de 12 V |

## Pasele Web (`App/`)

La parte de pago valida que el monto pagado sea **igual** al cobrado; si no, no abre y queda registrado en el historial. Los tres usos comparten una misma lógica de acceso.

| Uso | Qué hace | Dónde |
| --- | --- | --- |
| Caja | El celular muestra el QR de $0.01; al pagar, la caja se abre | `/kiosko/asset_caja` |
| Caja valiosa | Primero confirma el rostro de la persona autorizada; solo si coincide aparece el QR | `/kiosko/asset_caja_valiosa` |
| Contra entrega | El repartidor cobra con CoDi; desde cierto monto, primero se confirma el rostro de quien recibe | `/entregas` |

Todos pasan por la misma máquina de estados. En una caja, cada estado distinto de `locked` tiene fecha límite; una entrega termina en `delivered`.

```mermaid
stateDiagram-v2
  [*] --> locked
  locked --> awaiting_face: con verificación
  locked --> awaiting_payment: sin verificación
  awaiting_face --> awaiting_payment: rostro coincide
  awaiting_payment --> unlocked: Pey confirma el pago
  unlocked --> locked: cierre o vencimiento
  unlocked --> delivered: entrega confirmada
```

Las flechas que salen de `unlocked` dependen del tipo: una caja vuelve a `locked` y una entrega termina en `delivered`. Quién puede mover cada estado está acotado:

| Actor | Cómo se identifica | Puede |
| --- | --- | --- |
| Titular | Cookie `__Host-` creada al pedir el cobro | Ver su QR, verificar su rostro, cerrar su caja |
| Operador | Contraseña y cookie `__Host-` | Registrar y borrar rostros, cerrar cajas, ver eventos |
| Caja | Firma Standard Webhooks con su secreto | Recoger aperturas pendientes |
| Pey | Firma Standard Webhooks | Confirmar pagos |

Las cookies son `Secure; HttpOnly; SameSite=Strict`, las rutas que cambian algo exigen un encabezado anti-CSRF y ningún token vive en `localStorage`.

### El operador

Una persona operadora entra con contraseña para registrar rostros autorizados, cerrar cajas a la fuerza y ver la actividad. Solo ella puede dar de alta a alguien.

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

En computadora, la página principal trae una caja virtual para probar sin tener el equipo enfrente: dibuja la pantalla del firmware, mueve el servo de 35° a 12° y se abre cuando Pey confirma un pago real de $0.01.

- Es un dispositivo aparte (`dev_simulador`) con su propio casillero, así que no le quita aperturas a la caja física.
- Hace la misma consulta firmada que el firmware. La firma la pone el servidor: el navegador nunca ve el secreto del dispositivo ni certificados de AWS.
- El aviso por AWS IoT no se simula: consulta cada 3 s, como el equipo cuando no tiene MQTT.

<p align="center"><img src="./Docs/img/web-simulador.png" alt="Simulador de la caja en la página principal, abierto tras un pago" width="230"></p>

## Verificación de rostro

Pasele compara rostros **en el servidor** con Amazon Rekognition. El navegador solo envía una foto JPEG de 640 px tras pedir consentimiento explícito, y nunca recibe credenciales de AWS.

| Momento | Llamada | Qué se guarda |
| --- | --- | --- |
| El operador registra a la persona autorizada | `IndexFaces` | En Pasele, solo el `faceId` y la fecha del consentimiento. **La foto no se guarda** |
| Quien paga o recibe se verifica | `SearchFacesByImage` | Nada |
| Se borra a una persona | `DeleteFaces` | Se elimina de la colección y de la base, si ningún otro casillero la usa |

Una caja solo avanza al cobro si el rostro encontrado es **uno de los registrados para esa caja**, con una similitud mínima de 95 % y hasta 5 intentos por cobro. La credencial de AWS solo tiene permiso para esas tres acciones sobre una colección. Sin ella, la verificación falla con `503`: no hay modo simulado.

## La caja física (`Firmware/caja-core2/`)

Una **M5Stack Core2** mueve un servo que abre la tapa. El firmware valida los certificados de AWS y de Pasele (nunca desactiva la verificación TLS) y solo lleva el servo a dos posiciones: abierta a 12° y cerrada a 35°, de grado en grado (35 ms por grado) para no jalar picos de corriente.

<table>
  <tr>
    <td align="center"><img src="./Docs/img/foto-caja-pago-qr.jpg" alt="Celular con el QR CoDi de $0.01 frente a la caja con la Core2 esperando el pago" width="420"><br><sub><b>El cobro</b>: QR CoDi en el celular, la caja espera</sub></td>
    <td align="center"><img src="./Docs/img/foto-caja-arriba.jpg" alt="La caja vista desde arriba con la Core2 y el cableado del servo" width="420"><br><sub><b>El equipo</b>: Core2 y servo en la caja transparente</sub></td>
  </tr>
</table>

### Cómo se entera de un pago

Cuando Pey confirma un pago, Pasele publica un aviso en `pasele/devices/<id>/nudge` por AWS IoT. Ese aviso **no abre nada**: solo hace que la caja consulte ya. La consulta es un `POST /api/devices/<id>/unlock` firmado con Standard Webhooks (HMAC-SHA256 con `webhook-id`, `webhook-timestamp` y `webhook-signature`).

| Respuesta | Qué hace la caja |
| --- | --- |
| `200 {"open": []}` | Nada |
| `200 {"open": ["asset_caja"]}` | Abre. Esa apertura ya se consumió y no vuelve a llegar |
| `401` firma inválida · `409` petición repetida | No abre |
| Sin respuesta | Reintenta; la apertura espera hasta 5 minutos |

Si MQTT se cae, la caja consulta cada 3 s; con MQTT conectado, cada 30 s como respaldo. Cada `webhook-id` se acepta una sola vez y se rechazan relojes con más de 5 minutos de desfase.

### Firmware

- **Dos núcleos.** En uno corren botones, servo y actualización; en el otro, la pantalla y la red. La pantalla o un Wi-Fi lento nunca retrasan al servo.
- **Servo sin brincos.** La señal sale del periférico LEDC del ESP32 con el ángulo correcto desde el primer pulso. El último ángulo se recuerda en memoria RTC, nunca en la flash.
- **Botones.** El botón central cierra la caja tras un pago. Cinco toques seguidos son la llave de mantenimiento del dueño del equipo, que abre o cierra sin cobro, en el lugar; ningún pago se valida en la caja.
- **Actualización por Wi-Fi.** El firmware se actualiza por OTA con contraseña, sin desarmar la caja.

## Retrofit: un locker que ya existe

No hace falta comprar la caja. A un locker metálico normal se le monta la Core2 por fuera y, por dentro, un módulo con un relevador de 3.3 V que conmuta 12 V hacia una cerradura de solenoide. Es el mismo sistema y la misma consulta firmada; solo cambia que la señal es `HIGH` para abrir y `LOW` para cerrar.

<p align="center"><img src="./Docs/img/retrofit-demo.gif" alt="El retrofit funcionando en un locker real" width="420"></p>
<p align="center"><sub>El retrofit funcionando en un locker real.</sub></p>

El firmware es el mismo, compilado con el entorno `caja-digital` ([`lock_digital.cpp`](./Firmware/caja-core2/src/lock_digital.cpp)). La identidad, la consulta firmada y el aviso por AWS IoT no cambian.

<table>
  <tr>
    <td align="center"><img src="./Docs/img/retrofit-locker-pagada.jpg" alt="Core2 en la puerta de un locker mostrando Pagada" width="420"><br><sub><b>Por fuera</b>: la Core2 confirma el pago</sub></td>
    <td align="center"><img src="./Docs/img/retrofit-modulo-interior.jpg" alt="Módulo blanco con relevador dentro de la puerta del locker" width="420"><br><sub><b>Por dentro</b>: relevador y cerradura de 12 V</sub></td>
  </tr>
</table>

La señal se queda en `HIGH` hasta que alguien toca el botón central. Los 12 V van solo al relevador y a la cerradura, nunca a la Core2.

## Hardware y conexiones

Las dos versiones usan la misma Core2 y el mismo puerto (Port A, GPIO 33). Cambia solo lo que se conecta del otro lado.

| Hardware | Se usa en | Función |
| --- | --- | --- |
| M5Stack Core2 (ESP32, pantalla táctil de 320×240) | Caja y retrofit | Muestra el estado, consulta a Pasele y manda la señal |
| Servo y fuente de 5 V | Caja | Mueve el seguro: 12° abierta, 35° cerrada |
| Relevador de 3.3 V en carcasa blanca | Retrofit | Conmuta los 12 V |
| Cerradura de solenoide y fuente de 12 V | Retrofit | Libera la puerta del locker |
| Celular con la PWA | Ambos | Muestra el QR CoDi y verifica el rostro |

Así se conecta todo el sistema, de la app del banco a la cerradura:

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

En la caja, la señal del servo va al GPIO 33 y la tierra es común con la fuente de 5 V. En el retrofit, el GPIO 33 va a la entrada del relevador, los 12 V entran por `COM` y salen por `NO` hacia el solenoide.

## Qué funciona hoy

Cada fila indica dónde se puede revisar la evidencia.

| Capacidad | Estado | Evidencia |
| --- | --- | --- |
| Cobro CoDi con Pey, webhook firmado, monto exacto e idempotencia | **verificado** en pruebas automatizadas | [`App/tests/access.test.ts`](./App/tests/access.test.ts) |
| Pago real de $0.01 en producción: QR, pago recibido y caja abierta | **verificado** en grabación de pantalla | [capturas](#un-pago-real-paso-a-paso) |
| Rostro (registro, comparación, borrado) y entrega rápida | **verificado** en pruebas automatizadas | [`App/tests/face.test.ts`](./App/tests/face.test.ts) |
| Caja simulada con consulta firmada | **verificado** en pruebas automatizadas | [`App/tests/simulator.test.ts`](./App/tests/simulator.test.ts) |
| Firmware 0.2.16 para caja y retrofit | **compila** | [`Firmware/caja-core2/`](./Firmware/caja-core2/) |

Las 27 pruebas de `App/` pasan; no llaman a AWS ni a Pey. `npm audit --omit=dev` no reporta vulnerabilidades en lo que se despliega.

## Componentes de terceros

| Componente | Uso |
| --- | --- |
| API de Pey (CoDi) | Creación de QR, webhooks y conciliación de pagos |
| Next.js, React, TypeScript, Tailwind CSS | Aplicación web |
| Prisma y PostgreSQL | Persistencia |
| `standardwebhooks` | Verificación de firmas |
| AWS SDK (Rekognition, IoT Data Plane) | Rostros y aviso a la caja |
| `qrcode`, Radix UI | Dibujo del QR y botones accesibles |
| M5Unified, PubSubClient, ArduinoJson | Pantalla y botones de la Core2, MQTT y JSON en el firmware |

No se reutilizó firmware previo ni un SDK biométrico comercial.

## Divulgación

Se usaron herramientas de inteligencia artificial como apoyo en el código, el diseño y la documentación. Pasele no es un producto bancario oficial y no tiene relación con Pey más allá de usar su API durante el Hackatón México 2026.

---

*Pasele. Paga y pásale.*
