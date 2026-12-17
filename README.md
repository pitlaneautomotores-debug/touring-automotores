# PITLANE Workspace

Aplicación central de trabajo PITLANE.

- **Inicio:** acceso a las áreas operativas.
- **Inbox:** Inbox multicanal existente, servido bajo el mismo dominio mediante proxy de Vercel para conservar su sesión.
- **Expedientes:** aplicación operativa existente en `/workspace`, conectada a Airtable.
- **Captación:** formulario original conservado en `/captacion.html`.

## Integraciones
Airtable, Meta, Google Sheets y sus automatizaciones continúan en sus servicios actuales. No se migraron bases de datos ni se modificaron webhooks.

## Desarrollo
```sh
npm install
npm run dev
```

El proyecto se despliega en Preview desde `feat/pitlane-admin`. Producción no se modifica.
