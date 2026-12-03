# Componentes previos y de terceros

| Componente | Uso |
| --- | --- |
| Next.js / React / TypeScript | App web |
| Tailwind CSS | Estilos |
| Prisma + SQLite | Persistencia local |
| Pey API CoDi | Creación de QR y webhooks de pago |
| Standard Webhooks | Verificación de firma |
| qrcode | Render del `qrString` |
| Radix UI primitives | Botones accesibles (estilo shadcn) |
| Google Fonts (Fraunces, Source Sans 3, IBM Plex Mono) | Tipografía |

**No** se reutiliza firmware ESP32 ni SDK biométrico comercial en v1: la verificación facial usa embedding local en el navegador + similitud coseno con la cámara real (sin botones simulados).
