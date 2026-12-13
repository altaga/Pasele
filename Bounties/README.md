# Bounties Pey — proyectos independientes

Dos pasarelas CoDi (QR Banxico) con el API de Pey, sin código ni marca en común (Reglas §15):

| Proyecto | Carpeta | Qué hace |
| --- | --- | --- |
| **CoDi Gateway para Shopify** | [`shopify/`](./shopify/) | Cobra pedidos de Shopify con CoDi y los marca como pagados |
| **CoDi Gateway para WooCommerce** | [`wordpress/`](./wordpress/) | Plugin de WooCommerce que cobra con CoDi y marca el pedido como pagado |

<table>
  <tr>
    <td align="center"><img src="./shopify/docs/img/demo-pagina.png" alt="Demo de Shopify" width="380"><br><sub>Shopify</sub></td>
    <td align="center"><img src="./wordpress/docs/img/demo-modulo.png" alt="Demo de WooCommerce" width="380"><br><sub>WooCommerce</sub></td>
  </tr>
</table>

Así se ven las dos demos desplegadas; cada una vive en su propia carpeta y no depende de la otra.

El proyecto **Pasele Web** (Next.js, en [`../App`](../App)) es aparte y no forma parte de ningún bounty.

Los dos usan el mismo stack: AWS CDK, Lambda (Python 3.12) con API Gateway, DynamoDB, y Pey (crear QR CoDi y webhook `codi.qr.payment_received` con firma Standard Webhooks). Cada comercio lo despliega en **su propia cuenta de AWS** con **su propia llave de Pey**.

## Empezar

| Quiero… | Voy a… |
| --- | --- |
| Ver que funciona en producción | README de cada proyecto, sección «Ya está probado en producción» |
| Usarlo en mi tienda | README de cada proyecto, sección «Úsalo en tu tienda» |
| Entender el diseño | `docs/arquitectura.md` de cada proyecto |
| Probarlo | `docs/prueba.md` de cada proyecto |

## Archivos de esta carpeta

| Ruta | Para qué sirve |
| --- | --- |
| [`evidencia-produccion.md`](./evidencia-produccion.md) | Estado real de los dos backends en AWS, leído con la CLI |
| [`textos-entrega-pey-build.md`](./textos-entrega-pey-build.md) | Textos para pegar en el portal de pey.build |
| `shopify/local/`, `wordpress/local/` | Backend de cada proyecto en Docker, con DynamoDB Local |
| [`deploy-live.ps1`](./deploy-live.ps1) y [`deploy-live.py`](./deploy-live.py) | Actualizan los stacks que ya están desplegados conservando sus nombres |
| [`ops/iam/`](./ops/iam) | Políticas de IAM del usuario que despliega |

## Reglas y fechas

- Reglas §15: https://hackatonmexico.com/reglas · Premios: https://pey.build/prizes
- Resumen: [`../Docs/docs/hackaton-mexico-2026.md`](../Docs/docs/hackaton-mexico-2026.md)
- Postulación en pey.build y entrega hasta el **15 dic 2026 a las 23:59** (CDMX); resultados el 19 dic.
