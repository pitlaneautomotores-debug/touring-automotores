/**
 * PITLANE · Jarvis Google Sheets bridge
 * Bound Apps Script for the existing inventory spreadsheet.
 * Uses gid=1001 and the confirmed zero-based catalog columns.
 *
 * Required Script Property:
 *   PITLANE_JARVIS_SHARED_SECRET = same random secret as Vercel JARVIS_SHEETS_WRITE_SECRET
 *
 * Deploy as a Web App, execute as the spreadsheet owner, allow access to anyone; every POST is authenticated by the shared secret checked below.
 * The URL is configured in Vercel as JARVIS_SHEETS_WRITE_URL.
 */
const PITLANE_SHEET_GID = 1001;
const PITLANE_COLUMN = {
  id: 1,
  marca: 2,
  modelo: 3,
  version: 4,
  anio: 5,
  kilometros: 6,
  precio: 7,
  moneda: 8,
  caja: 9,
  descripcion: 11
};

function json_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const input = JSON.parse(e && e.postData && e.postData.contents || "{}");
    const expected = PropertiesService.getScriptProperties().getProperty("PITLANE_JARVIS_SHARED_SECRET");
    if (!expected || !input.secret || input.secret !== expected) {
      return json_({ ok: false, error: "No autorizado." });
    }
    if (input.action !== "update_vehicle") {
      return json_({ ok: false, error: "Acción no permitida." });
    }
    const id = String(input.id || "").trim();
    if (!id) return json_({ ok: false, error: "Falta el ID del vehículo." });
    const updates = input.fields && typeof input.fields === "object" ? input.fields : {};
    const keys = Object.keys(updates).filter(key => Object.prototype.hasOwnProperty.call(PITLANE_COLUMN, key) && key !== "id");
    if (!keys.length) return json_({ ok: false, error: "No hay campos editables." });

    lock.waitLock(10000);
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = spreadsheet.getSheets().find(item => item.getSheetId() === PITLANE_SHEET_GID);
    if (!sheet) return json_({ ok: false, error: "No se encontró la pestaña de inventario gid=1001." });

    const lastRow = sheet.getLastRow();
    if (lastRow < 2) return json_({ ok: false, error: "El catálogo no contiene vehículos." });
    const ids = sheet.getRange(2, PITLANE_COLUMN.id, lastRow - 1, 1).getDisplayValues().flat();
    const matches = [];
    ids.forEach((value, index) => { if (String(value).trim() === id) matches.push(index + 2); });
    if (matches.length !== 1) {
      return json_({ ok: false, error: matches.length ? "El ID aparece más de una vez; no se modificó nada." : "No se encontró el ID solicitado." });
    }

    const row = matches[0];
    const updated = {};
    keys.forEach(key => {
      let value = updates[key];
      if (["anio", "kilometros", "precio"].includes(key)) {
        value = Number(value);
        if (!Number.isFinite(value)) throw new Error("El campo " + key + " debe ser numérico.");
      }
      sheet.getRange(row, PITLANE_COLUMN[key]).setValue(value);
      updated[key] = value;
    });
    SpreadsheetApp.flush();

    const verified = {};
    keys.forEach(key => { verified[key] = sheet.getRange(row, PITLANE_COLUMN[key]).getValue(); });
    return json_({ ok: true, id, updated, verified });
  } catch (error) {
    return json_({ ok: false, error: error && error.message || "Error interno del puente." });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}
