# Componentes previos y de terceros

| Componente | Uso |
| --- | --- |
| Next.js / React / TypeScript | App web |
| Tailwind CSS | Estilos |
| Prisma + PostgreSQL | Persistencia (Docker en local, base gestionada en producción) |
| Pey API CoDi | Creación de QR y webhooks de pago |
| Standard Webhooks | Verificación de firma |
| Amazon Rekognition (`@aws-sdk/client-rekognition`) | Registro y comparación de rostros en el servidor |
| qrcode | Render del `qrString` |
| Radix UI primitives | Botones accesibles (estilo shadcn) |
| Google Fonts (Schibsted Grotesk, IBM Plex Mono) | Tipografía |

**No** se reutiliza firmware ESP32 ni SDK biométrico comercial.

## Uso de IA

Para este proyecto se usaron herramientas de inteligencia artificial como apoyo en el código, el diseño y la documentación.
