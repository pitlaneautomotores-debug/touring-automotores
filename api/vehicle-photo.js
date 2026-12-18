const { validSession, json } = require("./_lib/auth");
const { decodeFile, uploadAndAttach } = require("./_lib/notion-files");

module.exports = async function(req, res) {
  if (!validSession(req)) return json(res, 401, { error: "Sesión vencida. Volvé a ingresar." });
  if (req.method !== "POST") return json(res, 405, { error: "Método no permitido." });
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const filename = String(body.filename || "pitlane-foto.jpg").replace(/[^a-zA-Z0-9._ -]/g, "_").slice(0, 180);
    const contentType = String(body.contentType || "");
    if (!/^image\/(jpeg|png|webp|heic|heif|avif)$/i.test(contentType)) {
      return json(res, 415, { error: "Formato no admitido. Usá JPG, PNG, WebP o HEIC." });
    }
    const file = decodeFile(body.file, filename, contentType);
    const attachment = await uploadAndAttach({
      pageId: body.inspectionRecordId,
      property: "Foto / evidencia",
      filename,
      contentType,
      file
    });
    return json(res, 200, { uploaded: true, attachments: [attachment], recordId: attachment.pageId, source: "Notion" });
  } catch (error) {
    console.error("[PITLANE_NOTION_PHOTO_UPLOAD]", error?.stack || error);
    const status = error.status || 500;
    const message = status === 401 || status === 403
      ? "Notion rechazó la carga. Revisá los permisos de archivos de NOTION_API_KEY."
      : error.message || "No se pudo cargar la fotografía.";
    return json(res, status, { error: message });
  }
};
