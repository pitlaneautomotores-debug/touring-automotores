# PITLANE Unified Workspace — Preview

Esta rama reúne la aplicación operativa unificada de PITLANE.

## Módulos
- Inicio y navegación general.
- Captación y expedientes de vehículos.
- Stock y operaciones.
- Inbox multicanal integrado mediante el servicio existente de `pitlane-bot`.
- Consultas de valores y referencias de mercado.

## Integraciones existentes
- Airtable: fuente de datos operativa de los expedientes.
- Inbox: proxy hacia `pitlane-bot.vercel.app`.
- Meta y WhatsApp: permanecen en el servicio actual.
- Google Sheets: sus webhooks no se modifican.

## Seguridad y despliegue
- La aplicación requiere `ADMIN_PASSWORD`, `PITLANE_SSO_SECRET` (o `SESSION_SECRET`) y `AIRTABLE_PAT` configurados en Vercel Preview.
- No se modifica producción ni se reemplazan servicios externos.
- Esta rama se utiliza para validar el recorrido completo antes de cualquier promoción.

## Desarrollo
```sh
npm install
npm run build
npm run preview
```
