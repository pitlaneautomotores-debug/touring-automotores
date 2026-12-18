# PITLANE Workspace · integración operativa y Jarvis

## Fuente de verdad

El Workspace usa Notion como fuente operativa. El backend `api/data.js` consulta y escribe en estas bases:

| Módulo web / Jarvis | Data source de Notion |
| --- | --- |
| Expedientes | `439c772f-057f-8108-a8b1-000bf262bcc3` |
| Clientes | `439c772f-057f-81a0-aa74-000b7fab774e` |
| Inspecciones | `43ac772f-057f-8174-a622-000b3c8cb011` |
| Documentos | `439c772f-057f-81f6-b075-000b0e130ec7` |
| Conversaciones y seguimiento | `439c772f-057f-8110-8362-000b8039b253` |
| Interesados y ofertas | `43ac772f-057f-8141-8d6a-000b300d3254` |
| Referencias de mercado | `43ac772f-057f-8186-8e09-000b5df792c7` |
| Operaciones | `43ac772f-057f-81ff-ac16-000b38700d33` |
| Historial | `43ac772f-057f-8175-a452-000b84872cbd` |
| Ideas de contenido | `439c772f-057f-8179-a98b-000bf7646fae` |
| Actividades | `439c772f-057f-817b-bc90-000bbbc7866d` |

La integración interna debe tener permisos de lectura y escritura de contenido y acceso compartido a cada una de esas bases. El backend utiliza la variable sensible `NOTION_API_KEY`. No reutilizar la clave de Jarvis de solo lectura ni la conexión de ChatGPT.

## Variables de Vercel

Proyecto `pitlane-panel`, entorno Preview (variables compartidas por las ramas de Preview):

- `NOTION_API_KEY`: integración interna Notion con lectura/escritura en las bases de arriba.
- `JARVIS_GEMINI_PROXY_URL`: endpoint del proxy autenticado de Gemini en el Preview aislado de `pitlane-bot`. Ya está configurado en el Preview de `pitlane-panel`.
- `JARVIS_SHEETS_WRITE_URL`: URL del nuevo puente Apps Script para escritura de catálogo.
- `JARVIS_SHEETS_WRITE_SECRET`: secreto aleatorio compartido con Apps Script.

No pegar secretos en el repositorio, el frontend, Notion ni el chat.

## Jarvis

Jarvis puede consultar, crear y actualizar registros de Notion en los módulos listados. Para modificar un registro debe buscarlo primero y usar el ID exacto. No hay herramienta de borrado ni publicación automática de vehículos. Para enviar una respuesta desde el Inbox, Jarvis muestra el texto y exige una confirmación verbal en el turno siguiente; el backend de Inbox limita el envío a WhatsApp y consultas web. La asignación de código comercial queda condicionada a la aprobación de captación.

Herramientas disponibles:
- `buscar_conversaciones`, `consultar_mensajes` y `enviar_respuesta` para el Inbox multicanal. El envío exige que Jarvis muestre el texto y reciba una confirmación verbal en el turno siguiente.
- `listar_pendientes`
- `consultar_catalogo`
- `buscar_registros`
- `crear_registro`
- `actualizar_registro`
- `actualizar_catalogo` (solo cuando el puente Sheets está configurado y responde correctamente)

La grabación del iPad requiere HTTPS, permiso de micrófono, pantalla encendida y la interfaz abierta. El audio no se conserva; el contexto textual se guarda cifrado en cookie por un máximo de 8 horas.

## Google Sheets · lectura y escritura

La lectura actual utiliza el CSV publicado de la pestaña `gid=1001`, que no permite escritura. El webhook `SHEETS_WEBHOOK_URL` que usa Donna se mantiene intacto y no se reutiliza para acciones de catálogo.

Se agregó `scripts/jarvis-sheets-bridge.gs`, un puente independiente que:
- trabaja sobre la planilla a la que está vinculado el Apps Script;
- localiza la pestaña por `gid=1001`;
- localiza el vehículo por ID único de la primera columna;
- permite editar marca, modelo, versión, año, kilómetros, precio, moneda, caja y descripción;
- verifica la fila y devuelve los valores escritos;
- usa un secreto compartido y bloqueo para evitar escrituras concurrentes.

Para habilitarlo, el script debe agregarse como proyecto vinculado a la planilla original, guardar `PITLANE_JARVIS_SHARED_SECRET` en Script Properties y desplegarse como Web App ejecutada como el propietario. La URL de ese despliegue y el mismo secreto se guardan en las dos variables de Vercel indicadas arriba. El webhook de Donna no debe modificarse.

**Estado:** el código del puente y el cliente backend están preparados; no se puede considerar escritura activa hasta que exista una URL desplegada y el secreto correspondiente. La cuenta Google y Apps Script no están conectados a las herramientas disponibles en esta sesión.

## Límites y migración pendiente

- `api/data.js` ya apunta a Notion y no usa Airtable para lectura/escritura de registros.
- Las cargas de fotografías y documentos ahora usan el flujo File Uploads de Notion. Cada fotografía crea su propio registro de inspección para no sobrescribir archivos anteriores. El código del Workspace ya no referencia la API de Airtable; `AIRTABLE_PAT` quedó obsoleta en este proyecto.
- Meta/Inbox continúa en `pitlane-bot` y Supabase. Jarvis ya puede consultar conversaciones y mensajes; el envío requiere confirmación verbal y está limitado a WhatsApp y consultas web. Faltan pruebas reales autenticadas.
- Supabase no se retira sin auditar primero sus usos y almacenamiento.
- No se modifica producción durante esta fase.

## Verificación

1. Confirmar que `GET /api/jarvis` devuelve `configured: true`.
2. Probar que el Workspace carga expedientes, clientes, documentos, inspecciones, interesados, referencias, operaciones, historial y seguimiento desde Notion.
3. Crear y editar un registro de prueba en una base de ensayo y verificar el cambio desde Notion.
4. En Jarvis, consultar pendientes, buscar un expediente, crear un registro y actualizar un campo; verificar cada escritura.
5. Configurar el puente Sheets y probar una modificación no crítica, comprobando el valor devuelto por `verified`.
6. Probar las cargas de fotografías y documentos después de migrar sus endpoints.
7. Probar los recorridos reales de Inbox por canal antes de considerarlos operativos.

## Estado de la rama de rediseño · 18/12/2026

- Rama de trabajo: `feat/pitlane-black-white-redesign`. La rama `feat/pitlane-admin` se conserva intacta como respaldo.
- Las variables Preview existentes de sesión, acceso, SSO, proxy Gemini y Valumotor quedaron disponibles para todas las ramas Preview del proyecto. No se cambiaron sus valores ni se modificó Production.
- `NOTION_API_KEY` todavía no está configurada en Vercel. Sin esa integración, la interfaz puede abrir, pero los módulos que leen o escriben datos en Notion devolverán un error de configuración.
- `JARVIS_SHEETS_WRITE_URL` y `JARVIS_SHEETS_WRITE_SECRET` siguen pendientes. El puente Apps Script está en el repositorio, pero requiere desplegarse desde la planilla original. El webhook existente de Donna permanece intacto.
- No habilitar publicación automática ni borrar datos durante la migración.
