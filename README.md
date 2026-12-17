# PITLANE Workspace · base para Lovable

Esta rama es una base independiente para la nueva interfaz unificada.

## Estado actual
- Shell visual React + Vite.
- Navegación principal y pantalla de inicio.
- Acceso al Inbox actual y al Workspace de expedientes mediante vistas embebidas.
- La pantalla de captación original se conserva en `captacion.html`.
- Los endpoints existentes de esta rama se mantienen; no se migraron ni alteraron datos.

## Sistemas que siguen separados
- Inbox multicanal: `https://pitlane-bot.vercel.app/inbox.html`
- Expedientes y operaciones: `/workspace`
- Captación: `/captacion.html`
- Google Sheets, Airtable y Meta continúan con sus conexiones actuales.

## Próxima integración
Los módulos embebidos son una transición. La siguiente etapa es reemplazar cada vista por componentes nativos conectados a sus endpoints originales, validar autenticación y probar entrada/salida real de mensajes antes de retirar cualquier servicio anterior.

## Desarrollo
```sh
npm install
npm run dev
```
