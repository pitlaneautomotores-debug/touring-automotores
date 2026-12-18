# PITLANE Workspace

Aplicación central de trabajo PITLANE, con interfaz privada y navegación adaptativa.

## Módulos

Inicio, Captación, Inbox, Jarvis, Stock, Expedientes, Operación y Valores.

## Fuentes de datos

- Notion: fuente operativa para expedientes, clientes, inspecciones, documentos, seguimiento, interesados, mercado, operaciones, historial, ideas y actividades.
- Google Sheets: catálogo comercial; lectura mediante CSV publicado y escritura mediante puente Apps Script independiente cuando esté configurado.
- Vercel: hosting y backend privado.
- Meta: mensajería multicanal mediante el proyecto Pitlane Bot.
- Supabase: no retirar hasta verificar los usos de almacenamiento y backend.
- Airtable: eliminado del código del Workspace; expedientes, clientes y adjuntos pasan a Notion.

## Desarrollo

```sh
npm install
npm run dev
```

## Configuración

Ver [docs/jarvis-setup.md](docs/jarvis-setup.md). La aplicación requiere variables de entorno privadas en Vercel Preview. No se debe marcar como operativa una integración hasta probar una lectura y una escritura reales.
