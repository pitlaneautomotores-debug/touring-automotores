# PITLANE Workspace

Aplicación central de trabajo PITLANE, con interfaz privada y navegación adaptativa.

## Módulos

Inicio, Captación, Inbox, Jarvis, Stock, Expedientes, Operación y Valores.

## Fuentes de datos

- Notion: fuente operativa para expedientes, clientes, inspecciones, documentos, seguimiento, interesados, mercado, operaciones, historial, ideas y actividades.
- Google Sheets: catálogo comercial; lectura mediante CSV publicado y escritura mediante puente Apps Script independiente cuando esté configurado.
- Cloudflare Workers: hosting de la aplicación, recursos estáticos y API privada.
- Meta: mensajería multicanal mediante el proyecto Pitlane Bot existente.
- Supabase: conservar mientras el backend de mensajería siga almacenando conversaciones allí.
- Airtable: eliminado del código operativo del Workspace.

## Desarrollo local

```sh
npm install
npm run build
npm run dev:cloudflare
```

## Despliegue

La configuración está en `wrangler.jsonc`. Cloudflare Workers sirve `dist/` y enruta los endpoints `/api/*` mediante `worker/index.js`.

```sh
npm run build
npm run deploy:cloudflare
```

Antes del primer despliegue, configurar los secretos de Worker indicados en [docs/cloudflare-migration.md](docs/cloudflare-migration.md). No guardar credenciales en Git ni en variables expuestas al navegador.

## Integraciones

El Workspace utiliza Notion para los expedientes y documentos, Google Sheets para la lectura del catálogo y el servicio Pitlane Bot existente para el Inbox multicanal. La migración de hosting no modifica el bot de producción, Meta, Supabase ni el webhook de Google Sheets. Una integración solo se considera operativa después de probar su recorrido real de lectura y escritura.
