# Guion del video — CoDi Gateway para WooCommerce

Duración objetivo: **2:30** (límite de la entrega: 3:00). Flujo obligatorio: generar cobro → pago → reacción del producto.

## Antes de grabar

- [ ] Abre https://codi-woo-prueba.vercel.app y confirma que la tienda responde.
- [ ] Ventana limpia: sin marcadores, pestañas ajenas ni notificaciones.
- [ ] Prepara la grabación de pantalla del celular y activa «No molestar».
- [ ] Cada pago cuesta $0.01 MXN y no se devuelve. La creación de pedidos tiene límite: no pulses «Generar QR de cobro» repetidamente.
- [ ] **Tapa en la edición** tu nombre, CLABE, saldo, número de cuenta y cualquier dato de la app bancaria, también en el comprobante.
- [ ] No muestres consolas de AWS o Pey, archivos `.env` ni llaves.

## Escenas

| Tiempo | En pantalla | Voz |
| --- | --- | --- |
| 0:00–0:15 | Inicio de la página pública | «Este es CoDi Gateway para WooCommerce: un plugin para que una tienda cobre pedidos en pesos con un QR CoDi, usando el API de Pey.» |
| 0:15–0:35 | «Lo que WordPress responde ahora mismo» | «La página consulta en este momento una tienda WooCommerce en AWS. El módulo está activo, es compatible con HPOS y Checkout Blocks, y la llave del comercio está cifrada.» |
| 0:35–0:55 | «El entregable»: descarga del ZIP y SHA-256; después las capturas | «Este es el ZIP instalable. Así aparece en la lista de plugins, en los ajustes y como método de pago en el checkout.» |
| 0:55–1:15 | «Compra de prueba» → **Generar QR de cobro** | «Genero un pedido de un centavo. WooCommerce usa el método de pago del módulo, el backend crea el cobro en Pey y aquí está el QR.» |
| 1:15–1:45 | Celular escaneando el QR y autorizando (datos tapados) | «Lo escaneo con mi banco y pago. Es dinero real.» |
| 1:45–2:05 | El estado cambia solo; comprobante y «Pedidos en la tienda» | «Sin recargar, el pedido queda pagado en WooCommerce, con la transacción de Pey.» |
| 2:05–2:25 | Diagrama de [`arquitectura.md`](./arquitectura.md) | «Pey avisa con un webhook firmado. Si el aviso no llega, el backend consulta directamente a Pey y solo acepta el monto exacto.» |
| 2:25–2:30 | «Para usarlo en tu tienda» | «Cada comercio lo despliega con CDK en su propia cuenta de AWS y con su propia llave de Pey.» |

## Reglas para no afirmar de más

- La demo crea el pedido mediante una API de prueba firmada; no digas que estás haciendo clic en el checkout de la tienda.
- Si el pago tarda en confirmarse, deja la espera visible o corta con un rótulo que indique el salto de tiempo.
- No presentes el proyecto como producto oficial de Pey ni de Banxico.

## Al terminar

- [ ] Duración ≤ 3:00.
- [ ] Revisar cuadro por cuadro que no se vea ningún dato bancario o personal.
- [ ] Subirlo con acceso sin invitación y probar el enlace en una ventana privada.
