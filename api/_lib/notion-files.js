const NOTION_VERSION = "2026-12-01";
const MAX_BYTES = 3 * 1024 * 1024;

async function notionRequest(path, options = {}) {
  const token = String(process.env.NOTION_API_KEY || "").trim();
  if (!token) {
    const error = new Error("Falta NOTION_API_KEY en Vercel.");
    error.status = 503;
    throw error;
  }
  const response = await fetch("https://api.notion.com/v1/" + path, {
    ...options,
    headers: {
      Authorization: "Bearer " + token,
      "Notion-Version": NOTION_VERSION,
      ...(options.headers || {})
    },
    signal: AbortSignal.timeout(20000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.message || "Notion rechazó la operación.");
    error.status = response.status;
    throw error;
  }
  return data;
}

function decodeFile(value, filename, contentType) {
  const base64 = String(value || "").replace(/^data:[^;]+;base64,/, "").replace(/\s/g, "");
  if (!base64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) throw new Error("Archivo inválido.");
  const bytes = Buffer.from(base64, "base64");
  if (!bytes.length || bytes.length > MAX_BYTES) {
    const error = new Error("El archivo debe pesar hasta 3 MB.");
    error.status = 413;
    throw error;
  }
  return { bytes, filename, contentType };
}

async function uploadAndAttach({ pageId, property, filename, contentType, file }) {
  if (!/^[0-9a-f-]{32,36}$/i.test(String(pageId || ""))) {
    const error = new Error("Identificador de página Notion inválido.");
    error.status = 400;
    throw error;
  }
  const page = await notionRequest("pages/" + pageId);
  if (!page.properties?.[property] || page.properties[property].type !== "files") {
    const error = new Error("La página no tiene la propiedad de archivo esperada: " + property + ".");
    error.status = 400;
    throw error;
  }
  const upload = await notionRequest("file_uploads", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode: "single_part", filename, content_type: contentType })
  });
  const form = new FormData();
  form.append("file", new Blob([file.bytes], { type: contentType }), filename);
  const sent = await fetch("https://api.notion.com/v1/file_uploads/" + upload.id + "/send", {
    method: "POST",
    headers: { Authorization: "Bearer " + String(process.env.NOTION_API_KEY || "").trim(), "Notion-Version": NOTION_VERSION },
    body: form,
    signal: AbortSignal.timeout(30000)
  });
  const sentBody = await sent.json().catch(() => ({}));
  if (!sent.ok || sentBody.status === "failed") {
    const error = new Error(sentBody.message || "Notion no pudo recibir el archivo.");
    error.status = sent.status || 502;
    throw error;
  }
  const updated = await notionRequest("pages/" + pageId, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      properties: {
        [property]: { files: [{ type: "file_upload", file_upload: { id: upload.id } }] }
      }
    })
  });
  const attachment = updated.properties?.[property]?.files?.[0];
  return {
    id: upload.id,
    filename: attachment?.name || filename,
    url: attachment?.file?.url || attachment?.external?.url || "",
    pageId,
    property
  };
}

module.exports = { decodeFile, uploadAndAttach };
