# Verificación facial con Amazon Rekognition

Pasele compara rostros **en el servidor**. El navegador solo envía una foto JPEG de 640 px; nunca recibe credenciales de AWS.

## Qué hace

| Momento | Llamada a Rekognition | Qué se guarda |
| --- | --- | --- |
| Registrar a la persona autorizada (operador) o al destinatario de una entrega | `IndexFaces` | En Pasele, solo el `faceId` y la fecha del consentimiento. En AWS, el vector del rostro en la colección. **La foto no se guarda en ningún lado.** |
| Verificar a quien paga o recibe | `SearchFacesByImage` | Nada. El rostro de la consulta no se almacena |
| Borrar a una persona | `DeleteFaces` | Se elimina de la colección y de la base |

Una caja o una entrega solo se abre si el rostro encontrado es **uno de los registrados para ese casillero**, aunque la colección tenga rostros de otros. Se permiten 5 intentos por cobro.

Sin credenciales, la verificación falla con `503`: no hay modo simulado.

## Puesta en marcha

1. Crea la colección (una vez):

```powershell
aws rekognition create-collection --collection-id pasele-faces --region us-east-1
```

2. Crea un usuario de IAM solo para Pasele con esta política mínima y genera su llave de acceso:

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Action": ["rekognition:IndexFaces", "rekognition:SearchFacesByImage", "rekognition:DeleteFaces"],
    "Resource": "arn:aws:rekognition:us-east-1:<tu-cuenta>:collection/pasele-faces"
  }]
}
```

3. Pon en las variables de entorno **del servidor** (Vercel, o `App/.env` en local): `REKOGNITION_ACCESS_KEY_ID`, `REKOGNITION_SECRET_ACCESS_KEY`, `REKOGNITION_REGION` y `REKOGNITION_COLLECTION_ID`. Ninguna lleva el prefijo `NEXT_PUBLIC_`.

`FACE_MIN_SIMILARITY` (0–100, por defecto 95) fija qué tan parecido debe ser el rostro. AWS recomienda 99 para decisiones de seguridad; en cámaras de celular conviene probar entre 95 y 99.

## Privacidad

- El rostro es un dato biométrico sensible. Se pide **consentimiento explícito** antes de cada foto y se explica que se envía a Amazon Rekognition.
- Los datos se procesan en la región de AWS configurada (`us-east-1` es Estados Unidos).
- Borrar a una persona (`DELETE /api/assets/:id/face/enroll`) la quita también de la colección.

## Límites

- **No hay prueba de vida.** Una foto de la cara de la persona autorizada, mostrada a la cámara, podría pasar. Para una caja con algo realmente valioso, el siguiente paso es [Face Liveness](https://docs.aws.amazon.com/rekognition/latest/dg/face-liveness.html), que además necesita credenciales temporales para el navegador.
- En contra entrega solo se comprueba que quien recibe se parece a la foto tomada al crear el pedido. No se valida ninguna credencial oficial.

## Pruebas

`npm test` usa un motor de reconocimiento de pruebas (solo en `tests/`) para comprobar la lógica de Pasele: quién abre, intentos, borrado y entregas. **No** llama a AWS. La integración con Rekognition real solo se puede comprobar con credenciales.
