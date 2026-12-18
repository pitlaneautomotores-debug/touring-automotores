# Jarvis · primer prototipo

## Alcance implementado

- Módulo privado dentro de PITLANE Workspace, protegido por la sesión pitlane_admin.
- Captura de audio desde el micrófono del navegador con getUserMedia() y MediaRecorder.
- Transcripción en backend mediante Gemini API (`gemini-3.8-flash`) con audio enviado al backend.
- Respuesta mediante Gemini API `generateContent` con function calling.
- Herramienta de solo lectura listar_pendientes, conectada a la fuente de datos Notion Actividad activa · tablero.
- Herramienta de solo lectura consultar_catalogo, conectada al CSV publicado de Google Sheets (pestaña gid=1001). No usa ni modifica SHEETS_WEBHOOK_URL.
- Voz de salida mediante SpeechSynthesis del navegador, activada desde la interacción inicial del usuario.
- No se guardan archivos de audio ni transcripciones en una base de datos de PITLANE. El texto de los dos últimos intercambios se conserva temporalmente en una cookie cifrada durante un máximo de 8 horas; Gemini procesa audio y texto mediante solicitudes puntuales; el contexto conversacional se conserva solo en cookie cifrada.
- No se implementan escrituras, envío de mensajes, automatizaciones ni acceso a Airtable.

## Variables de entorno

Crear una clave desde [Google AI Studio](https://aistudio.google.com/api-keys) y guardarla en Vercel como `GEMINI_API_KEY` para Preview de `feat/pitlane-admin`. No habilitar Cloud Billing para esta primera prueba; la disponibilidad de cuota gratuita depende del proyecto y de la cuenta. requeridas en Vercel Preview

- GEMINI_API_KEY: clave de Google AI Studio, solo backend.
- GEMINI_MODEL: opcional; por defecto `gemini-3.8-flash`.
- JARVIS_NOTION_API_KEY: secreto de la integración interna de Notion, solo backend.

No pegar secretos en el repositorio, el frontend, Notion ni el chat.

## Permisos de Notion

Crear una integración interna exclusiva para Jarvis, con permiso de lectura de contenido. Compartir únicamente la base Actividad activa · tablero con esa integración. No reutilizar la integración de escritura del Workspace general ni compartir otras bases con Jarvis. El data source utilizado por el endpoint es 439c772f-057f-817b-bc90-000bbbc7866d.

La herramienta consulta:
- Activa = true
- Estado = Por hacer o En curso

Devuelve actividad, estado, prioridad, área, fecha objetivo, resultado esperado y URL de la página.

## Catálogo de Google Sheets

La herramienta consultar_catalogo lee el CSV público que ya utiliza Donna. El código de origen de pitlane-bot confirma la pestaña gid=1001 y el mapeo posicional: ID (0), marca (1), modelo (2), versión (3), año (4), kilómetros (5), precio (6), moneda (7), caja (8) y descripción (10). Solo devuelve filas con ID, marca, modelo y precio válido. La búsqueda es de solo lectura y no llama al webhook SHEETS_WEBHOOK_URL.

## Límites de la primera versión

- El backend conserva hasta dos intercambios recientes en una cookie HttpOnly cifrada, vinculada a la sesión y con vencimiento de 8 horas. El historial no se envía desde el cliente ni se guarda en una base de datos.
- Grabación máxima de 30 segundos y 2,5 MB.
- La síntesis de voz depende de las voces instaladas en Safari/iPadOS.
- El iPad debe permanecer con el Workspace abierto, pantalla encendida, conexión a internet y permiso de micrófono concedido.
- No se promete funcionamiento con pantalla bloqueada ni en segundo plano.

## Verificación

Después de configurar las variables en Preview:
1. Ingresar al Workspace.
2. Abrir Jarvis y confirmar que desaparece el aviso de configuración pendiente.
3. Permitir acceso al micrófono.
4. Preguntar por los pendientes activos.
5. Verificar que el transcript coincide con lo dicho y que la respuesta refleja las filas reales de Notion.
6. Preguntar por un modelo del catálogo y verificar que la respuesta coincide con Google Sheets.
7. Confirmar que la respuesta se reproduce en voz alta.
