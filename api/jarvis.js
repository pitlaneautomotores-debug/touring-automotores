const { validSession, json } = require("./_lib/auth");
const crypto = require("node:crypto");

const NOTION_DATA_SOURCE_ID = "439c772f-057f-817b-bc90-000bbbc7866d";
const OPENAI_URL = "https://api.openai.com/v1";
const CATALOGO_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vTA2DICZm2m_rzEcA_MMLwqdCLcuQxa8imn-0lPKo_I2F6VWUoxLPT9wdqa-T51EE2-AErDNRnyBBIh/pub?gid=1001&single=true&output=csv";
const MAX_AUDIO_BYTES = 2.5 * 1024 * 1024;
const HISTORY_COOKIE = "jarvis_context";
const HISTORY_MAX_AGE = 60 * 60 * 8;

function historySecret() {
  return process.env.PITLANE_SSO_SECRET || process.env.SESSION_SECRET || "";
}
function cookieValue(req, name) {
  const raw = req.headers.cookie || "";
  const part = raw.split(";").map(x => x.trim()).find(x => x.startsWith(name + "="));
  return part ? decodeURIComponent(part.slice(name.length + 1)) : "";
}
function readHistory(req) {
  try {
    const secret = historySecret();
    const parts = cookieValue(req, HISTORY_COOKIE).split(".");
    if (!secret || parts.length !== 3) return [];
    const [ivPart, tagPart, dataPart] = parts;
    const key = crypto.createHash("sha256").update(secret).digest();
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivPart, "base64url"));
    decipher.setAuthTag(Buffer.from(tagPart, "base64url"));
    const clear = Buffer.concat([
      decipher.update(Buffer.from(dataPart, "base64url")),
      decipher.final()
    ]).toString("utf8");
    const history = JSON.parse(clear);
    if (!Array.isArray(history)) return [];
    return history.filter(x => ["user", "assistant"].includes(x.role) && typeof x.content === "string").slice(-4);
  } catch {
    return [];
  }
}
function writeHistory(res, history) {
  const secret = historySecret();
  if (!secret) return;
  const key = crypto.createHash("sha256").update(secret).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const clear = JSON.stringify(history.slice(-4).map(x => ({ role: x.role, content: String(x.content).slice(0, 500) })));
  const encrypted = Buffer.concat([cipher.update(clear, "utf8"), cipher.final()]);
  const token = [
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    encrypted.toString("base64url")
  ].join(".");
  res.setHeader("Set-Cookie", HISTORY_COOKIE + "=" + encodeURIComponent(token) + "; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=" + HISTORY_MAX_AGE);
}

function readText(item) {
  if (!item) return "";
  if (typeof item === "string") return item;
  if (Array.isArray(item)) return item.map(x => x.plain_text || x.text?.content || "").join("");
  return item.plain_text || item.name || "";
}
function getTask(page) {
  const p = page.properties || {};
  return {
    actividad: readText(p.Actividad?.title),
    estado: p.Estado?.status?.name || "",
    prioridad: p.Prioridad?.select?.name || "",
    area: p["Área"]?.select?.name || "",
    fecha: p["Fecha objetivo"]?.date?.start || "",
    resultado: readText(p["Resultado esperado"]?.rich_text),
    url: page.url || ""
  };
}
async function listarPendientes() {
  const token = String(process.env.JARVIS_NOTION_API_KEY || "").trim();
  if (!token) return { error: "La integración de Notion todavía no está configurada en el backend." };
  const response = await fetch("https://api.notion.com/v1/data_sources/" + NOTION_DATA_SOURCE_ID + "/query", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Notion-Version": "2025-09-03",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      page_size: 100,
      filter: {
        and: [
          { property: "Activa", checkbox: { equals: true } },
          { or: [
          { property: "Estado", status: { equals: "Por hacer" } },
          { property: "Estado", status: { equals: "En curso" } }
        ] }
        ]
      }
    })
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body.message || body.error || "No se pudo consultar Notion.");
    error.status = response.status;
    throw error;
  }
  const priority = { Alta: 0, Media: 1, Baja: 2 };
  const tasks = (body.results || []).map(getTask).filter(t => t.actividad);
  tasks.sort((a, b) =>
    (priority[a.prioridad] ?? 3) - (priority[b.prioridad] ?? 3) ||
    (a.fecha || "9999").localeCompare(b.fecha || "9999")
  );
  return { total: tasks.length, tareas: tasks.slice(0, 30) };
}
function parseCSV(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; }
        else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (ch !== "\r") cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
function numberFromCell(value) {
  const digits = String(value || "").replace(/\D/g, "");
  return digits ? Number(digits) : 0;
}
async function consultarCatalogo(query) {
  const response = await fetch(CATALOGO_CSV_URL, { cache: "no-store", signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error("No se pudo leer el catálogo publicado de Google Sheets.");
  const rows = parseCSV(await response.text()).slice(1);
  const vehicles = rows.filter(row => row[0] && row[1] && row[2] && numberFromCell(row[6]) > 0).map(row => ({
    id: String(row[0]).trim(),
    marca: String(row[1]).trim(),
    modelo: String(row[2]).trim(),
    version: String(row[3] || "").trim(),
    anio: String(row[4] || "").trim(),
    kilometros: numberFromCell(row[5]),
    precio: numberFromCell(row[6]),
    moneda: String(row[7] || "USD").trim().toUpperCase(),
    caja: String(row[8] || "").trim(),
    descripcion: String(row[10] || "").trim()
  }));
  const terms = String(query || "").toLocaleLowerCase("es-AR").split(/\s+/).filter(Boolean);
  const matches = terms.length
    ? vehicles.filter(vehicle => {
        const haystack = [vehicle.id, vehicle.marca, vehicle.modelo, vehicle.version, vehicle.anio, vehicle.caja, vehicle.descripcion].join(" ").toLocaleLowerCase("es-AR");
        return terms.every(term => haystack.includes(term));
      })
    : vehicles;
  return { fuente: "Google Sheets · catálogo publicado (solo lectura)", total: matches.length, vehiculos: matches.slice(0, 20) };
}
function outputText(response) {
  if (typeof response.output_text === "string") return response.output_text.trim();
  return (response.output || []).filter(x => x.type === "message")
    .flatMap(x => x.content || []).filter(x => x.type === "output_text")
    .map(x => x.text || "").join("\n").trim();
}
async function openAI(path, options) {
  const response = await fetch(OPENAI_URL + path, options);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body.error?.message || "OpenAI no pudo procesar la solicitud.");
    error.status = response.status;
    throw error;
  }
  return body;
}
async function transcribe(audioBase64, mimeType) {
  const buffer = Buffer.from(audioBase64, "base64");
  if (!buffer.length || buffer.length > MAX_AUDIO_BYTES) {
    const error = new Error("El audio está vacío o supera el límite de 2,5 MB.");
    error.status = 413;
    throw error;
  }
  const safeMime = String(mimeType || "").split(";")[0].toLowerCase();
  const extension = safeMime === "audio/mp4" || safeMime === "audio/m4a" ? "m4a"
    : safeMime === "audio/webm" ? "webm"
    : safeMime === "audio/wav" || safeMime === "audio/x-wav" ? "wav"
    : safeMime === "audio/mpeg" ? "mp3" : "";
  if (!extension) {
    const error = new Error("Formato de audio no compatible con la transcripción.");
    error.status = 415;
    throw error;
  }
  const form = new FormData();
  form.append("file", new Blob([buffer], { type: safeMime }), "jarvis-audio." + extension);
  form.append("model", process.env.OPENAI_TRANSCRIBE_MODEL || "gpt-transcribe");
  form.append("languages[]", "es");
  form.append("prompt", "Conversación en español rioplatense sobre PITLANE, Jarvis, vehículos, tareas y operaciones. Nombres propios frecuentes: Yerba Buena, Tucumán, Ford Ranger.");
  for (const keyword of ["PITLANE", "Jarvis", "Yerba Buena", "Tucumán", "Ford Ranger"]) form.append("keywords[]", keyword);
  const result = await openAI("/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: "Bearer " + process.env.OPENAI_API_KEY },
    body: form
  });
  return String(result.text || "").trim();
}
async function respond(transcript, history) {
  const tools = [
    {
      type: "function",
      name: "listar_pendientes",
      description: "Consulta las actividades activas de PITLANE en Notion. Usala cuando el usuario pregunte por pendientes, tareas, agenda o actividades abiertas. Es exclusivamente de lectura.",
      parameters: { type: "object", properties: {}, required: [], additionalProperties: false },
      strict: true
    },
    {
      type: "function",
      name: "consultar_catalogo",
      description: "Busca vehículos actualmente publicados en el catálogo de Google Sheets. Usala cuando el usuario pregunte por autos disponibles, stock, modelos, versiones, años, kilometraje o precios. Es exclusivamente de lectura. query debe ser una búsqueda breve con los términos que identifiquen el vehículo o tipo de unidad; usar cadena vacía para listar el catálogo.",
      parameters: {
        type: "object",
        properties: { query: { type: "string", description: "Marca, modelo, versión, año u otros términos para filtrar el catálogo. Cadena vacía para todos." } },
        required: ["query"],
        additionalProperties: false
      },
      strict: true
    }
  ];
  const instructions = [
    "Sos Jarvis, el asistente operativo de PITLANE.",
    "Respondé siempre en español argentino natural, con frases breves y claras, adecuadas para escucharse en voz alta.",
    "No afirmes que sos ChatGPT ni que compartís automáticamente sus conversaciones o memoria.",
    "Para preguntas sobre pendientes, tareas, agenda o actividades abiertas, usá listar_pendientes antes de responder.",
    "Para preguntas sobre vehículos, stock, versiones, kilometraje o precios, usá consultar_catalogo antes de responder.",
    "Usá únicamente los datos devueltos por las herramientas. No inventes vehículos, disponibilidad, precios, fechas, prioridades ni resultados.",
    "Si una herramienta informa un error o no está configurada, explicalo claramente. No simules haber consultado una fuente.",
    "En esta primera versión solo podés consultar información. No crees, edites, completes ni elimines tareas, no cambies datos y no envíes mensajes."
  ].join("\n");
  const model = process.env.OPENAI_MODEL || "gpt-4.1-mini";
  let input = [...history, { role: "user", content: transcript }];
  let response = await openAI("/responses", {
    method: "POST",
    headers: { Authorization: "Bearer " + process.env.OPENAI_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ model, instructions, input, tools, tool_choice: "auto", max_output_tokens: 450, store: false })
  });
  const usedTools = [];
  const results = [];
  for (let round = 0; round < 3; round++) {
    const calls = (response.output || []).filter(item => item.type === "function_call");
    if (!calls.length) return { answer: outputText(response), tools: usedTools, toolResults: results };
    const outputs = [];
    for (const call of calls.slice(0, 2)) {
      let args = {};
      try { args = JSON.parse(call.arguments || "{}"); } catch {}
      let result;
      try {
        if (call.name === "listar_pendientes") result = await listarPendientes();
        else if (call.name === "consultar_catalogo") result = await consultarCatalogo(args.query || "");
        else result = { error: "Herramienta no disponible." };
      } catch (error) {
        result = { error: error.message || "No se pudo consultar la fuente." };
      }
      usedTools.push(call.name);
      results.push({ tool: call.name, result });
      outputs.push({ type: "function_call_output", call_id: call.call_id, output: JSON.stringify(result) });
    }
    input = [...input, ...(response.output || []), ...outputs];
    response = await openAI("/responses", {
      method: "POST",
      headers: { Authorization: "Bearer " + process.env.OPENAI_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ model, instructions, input, tools, tool_choice: "auto", max_output_tokens: 450, store: false })
    });
  }
  return { answer: outputText(response) || "La consulta superó el límite de pasos de esta versión.", tools: usedTools, toolResults: results };
}
module.exports = async function (req, res) {
  if (!validSession(req)) return json(res, 401, { error: "Sesión vencida. Volvé a ingresar." });
  if (req.method === "GET") {
    const missing = [];
    if (!process.env.OPENAI_API_KEY) missing.push("OPENAI_API_KEY");
    if (!process.env.JARVIS_NOTION_API_KEY) missing.push("NOTION_API_KEY");
    return json(res, 200, { configured: missing.length === 0, missing });
  }
  if (req.method !== "POST") return json(res, 405, { error: "Método no permitido." });
  if (!process.env.OPENAI_API_KEY) return json(res, 503, { error: "Falta configurar OPENAI_API_KEY en Vercel." });
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const transcript = body.transcript ? String(body.transcript).trim() : await transcribe(String(body.audioBase64 || ""), String(body.mimeType || ""));
    if (!transcript) return json(res, 422, { error: "No se detectó voz en el audio." });
    const history = readHistory(req);
    const result = await respond(transcript, history);
    const nextHistory = [
      ...history,
      { role: "user", content: transcript },
      { role: "assistant", content: result.answer || "" }
    ].slice(-4);
    writeHistory(res, nextHistory);
    return json(res, 200, { transcript, answer: result.answer, tools: result.tools || [], toolResults: result.toolResults || [] });
  } catch (error) {
    console.error("[JARVIS_ERROR]", error && (error.stack || error.message || String(error)));
    return json(res, error.status && error.status >= 400 && error.status < 500 ? error.status : 502, {
      error: error.message || "Jarvis no pudo completar la consulta."
    });
  }
};
module.exports.config = { api: { bodyParser: { sizeLimit: "4mb" } } };
