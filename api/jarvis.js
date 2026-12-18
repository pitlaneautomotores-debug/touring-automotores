const { validSession, json } = require("./_lib/auth");
const crypto = require("node:crypto");

const NOTION_DATA_SOURCE_ID = "439c772f-057f-817b-bc90-000bbbc7866d";
const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/";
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
async function actualizarCatalogo(id, fields) {
  const url = String(process.env.JARVIS_SHEETS_WRITE_URL || "").trim();
  const secret = String(process.env.JARVIS_SHEETS_WRITE_SECRET || "").trim();
  if (!url || !secret) return { error: "La escritura de Google Sheets todavía no está habilitada. Falta configurar el puente de escritura independiente; el webhook de Donna permanece intacto." };
  if (!id) return { error: "Necesito el ID exacto del vehículo del catálogo. Primero buscá el vehículo." };
  const allowed = ["marca","modelo","version","anio","kilometros","precio","moneda","caja","descripcion"];
  const safeFields = {};
  for (const [key,value] of Object.entries(fields || {})) {
    if (allowed.includes(key) && value !== undefined && value !== null) safeFields[key] = value;
  }
  if (!Object.keys(safeFields).length) return { error: "No hay campos editables válidos para la planilla." };
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ secret, action: "update_vehicle", id: String(id), fields: safeFields }),
    signal: AbortSignal.timeout(15000)
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.ok) return { error: body.error || "Google Sheets no confirmó la actualización." };
  return { actualizado: true, id: String(id), campos: Object.keys(safeFields), verificacion: body.updated || null };
}
function geminiModel() {
  return process.env.GEMINI_MODEL || "gemini-3.8-flash";
}
async function geminiGenerate(contents, options = {}) {
  const key = String(process.env.GEMINI_API_KEY || "").trim();
  if (!key) throw new Error("Falta configurar GEMINI_API_KEY en Vercel.");
  const response = await fetch(GEMINI_URL + encodeURIComponent(geminiModel()) + ":generateContent", {
    method: "POST",
    headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
    body: JSON.stringify({
      contents,
      ...(options.systemInstruction ? { systemInstruction: { parts: [{ text: options.systemInstruction }] } } : {}),
      ...(options.tools ? { tools: options.tools } : {}),
      generationConfig: { temperature: 0.25, maxOutputTokens: 500 }
    })
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body.error?.message || "Gemini no pudo procesar la solicitud.");
    error.status = response.status;
    throw error;
  }
  return body;
}
function candidateContent(response) {
  return response.candidates?.[0]?.content || { role: "model", parts: [] };
}
function candidateText(response) {
  return (candidateContent(response).parts || []).filter(part => typeof part.text === "string").map(part => part.text).join("\n").trim();
}
async function transcribe(audioBase64, mimeType) {
  const buffer = Buffer.from(audioBase64, "base64");
  if (!buffer.length || buffer.length > MAX_AUDIO_BYTES) {
    const error = new Error("El audio está vacío o supera el límite de 2,5 MB.");
    error.status = 413;
    throw error;
  }
  const safeMime = String(mimeType || "").split(";")[0].toLowerCase();
  const supported = ["audio/mp4", "audio/m4a", "audio/webm", "audio/wav", "audio/x-wav", "audio/mpeg", "audio/ogg", "audio/aac", "audio/flac"];
  if (!supported.includes(safeMime)) {
    const error = new Error("Formato de audio no compatible con Gemini.");
    error.status = 415;
    throw error;
  }
  const result = await geminiGenerate([{
    role: "user",
    parts: [
      { text: "Transcribí exactamente el audio en español. Devolvé únicamente las palabras pronunciadas, sin resumir, traducir ni agregar comentarios. Conservá nombres propios y términos de PITLANE. Si no hay voz inteligible, devolvé una cadena vacía." },
      { inlineData: { mimeType: safeMime, data: audioBase64 } }
    ]
  }]);
  return candidateText(result).replace(/^["“]|["”]$/g, "").trim();
}

const workspaceData = require("./data").dataTools;
const WORKSPACE_TABLES = ["vehicles","clients","inspections","documents","followup","leads","market","operations","history","ideas","tasks"];

function plain(value) {
  if (value == null) return "";
  if (Array.isArray(value)) return value.map(plain).join(" ");
  if (typeof value === "object") return Object.values(value).map(plain).join(" ");
  return String(value);
}
async function buscarRegistros(table, query) {
  if (!WORKSPACE_TABLES.includes(table)) return { error: "Módulo no disponible." };
  const pages = await workspaceData.querySource(table);
  const names = table === "vehicles" ? await workspaceData.relationTitleIndex() : {};
  const records = pages.map(page => workspaceData.toRecord(page, table, names));
  const terms = String(query || "").toLocaleLowerCase("es-AR").split(/\s+/).filter(Boolean);
  const matches = terms.length
    ? records.filter(record => terms.every(term => plain(record.fields).toLocaleLowerCase("es-AR").includes(term)))
    : records;
  return { fuente: "Notion · " + table, total: matches.length, registros: matches.slice(0, 20).map(record => ({ id: record.id, url: record.url, fields: record.fields })) };
}
async function crearRegistro(table, fields) {
  if (!WORKSPACE_TABLES.includes(table)) return { error: "Módulo no disponible." };
  const properties = workspaceData.buildProperties(table, fields || {});
  if (!Object.keys(properties).length) return { error: "No hay campos válidos para crear el registro." };
  if (table === "vehicles") {
    if (!fields?.Expediente || !fields?.Marca || !fields?.Modelo) return { error: "Para crear un expediente necesito nombre, marca y modelo." };
    if (fields["Código PL definitivo"]) return { error: "No se puede asignar código comercial antes de aprobar la captación." };
    if (!fields["Estado del proceso"]) properties["Estado comercial"] = { status: { name: "En evaluación" } };
  }
  const page = await workspaceData.notion("pages", {
    method: "POST",
    body: JSON.stringify({ parent: { type: "data_source_id", data_source_id: workspaceData.SOURCES[table] }, properties })
  });
  return { creado: true, modulo: table, id: page.id, url: page.url, titulo: page.properties?.[Object.keys(page.properties || {}).find(k => page.properties[k]?.type === "title")]?.title?.map(x => x.plain_text).join("") || "Registro" };
}
async function actualizarRegistro(table, recordId, fields) {
  if (!WORKSPACE_TABLES.includes(table)) return { error: "Módulo no disponible." };
  if (!/^[0-9a-f-]{32,36}$/i.test(String(recordId || ""))) return { error: "Necesito el identificador exacto del registro. Buscalo antes de modificarlo." };
  const properties = workspaceData.buildProperties(table, fields || {});
  if (!Object.keys(properties).length) return { error: "No hay campos válidos para actualizar." };
  if (table === "vehicles" && fields?.["Código PL definitivo"] && !fields?.["Estado del proceso"]) {
    const current = await workspaceData.notion("pages/" + recordId);
    const status = current.properties?.["Estado comercial"]?.status?.name;
    if (!["Captación aprobada","Aprobado para publicar","Publicado","En negociación","Reservado","Transferencia en curso","Entregado / cerrado","Vendido"].includes(status)) {
      return { error: "Primero debe estar aprobada la captación para asignar un código comercial." };
    }
  }
  const page = await workspaceData.notion("pages/" + recordId, { method: "PATCH", body: JSON.stringify({ properties }) });
  return { actualizado: true, modulo: table, id: page.id, url: page.url };
}
async function listarPendientes() {
  const pages = await workspaceData.querySource("tasks");
  const tasks = pages.map(page => workspaceData.toRecord(page, "tasks")).map(record => ({
    actividad: record.fields.Actividad,
    estado: record.fields.Estado,
    prioridad: record.fields.Prioridad,
    area: record.fields["Área"],
    fecha: record.fields["Fecha objetivo"],
    resultado: record.fields["Resultado esperado"],
    activa: record.fields.Activa,
    url: record.url
  })).filter(task => task.activa && ["Por hacer","En curso"].includes(task.estado));
  const priority = { Alta: 0, Media: 1, Baja: 2 };
  tasks.sort((a,b) => (priority[a.prioridad] ?? 3) - (priority[b.prioridad] ?? 3) || (a.fecha || "9999").localeCompare(b.fecha || "9999"));
  return { total: tasks.length, tareas: tasks.slice(0,30) };
}

async function respond(transcript, history) {
  const tools = [{
    functionDeclarations: [
      {
        name: "listar_pendientes",
        description: "Consulta tareas activas de PITLANE en Notion. Usala para pendientes, agenda y actividades abiertas.",
        parameters: { type: "OBJECT", properties: {} }
      },
      {
        name: "consultar_catalogo",
        description: "Busca vehículos del catálogo publicado de Google Sheets. Es de solo lectura.",
        parameters: { type: "OBJECT", properties: { query: { type: "STRING", description: "Marca, modelo, versión o identificador. Vacío para todo." } }, required: ["query"] }
      },
      {
{
        name: "actualizar_catalogo",
        description: "Actualiza un vehículo existente directamente en la planilla Google Sheets. Primero consultá el catálogo para obtener el ID exacto. Solo usala si el usuario pidió expresamente el cambio. Campos: marca, modelo, version, anio, kilometros, precio, moneda, caja, descripcion.",
        parameters: { type: "OBJECT", properties: { id: { type: "STRING" }, fields: { type: "OBJECT" } }, required: ["id","fields"] }
      },
              name: "buscar_registros",
        description: "Busca registros en cualquier módulo del Workspace Notion. Siempre buscá antes de editar. Tablas: vehicles, clients, inspections, documents, followup, leads, market, operations, history, ideas, tasks.",
        parameters: { type: "OBJECT", properties: { table: { type: "STRING", enum: WORKSPACE_TABLES }, query: { type: "STRING", description: "Nombre, patente, teléfono, modelo o términos de búsqueda." } }, required: ["table","query"] }
      },
      {
        name: "crear_registro",
        description: "Crea un registro nuevo en una base del Workspace Notion cuando el usuario lo pida expresamente. Tablas: vehicles, clients, inspections, documents, followup, leads, market, operations, history, ideas, tasks.",
        parameters: { type: "OBJECT", properties: { table: { type: "STRING", enum: WORKSPACE_TABLES }, fields: { type: "OBJECT", description: "Campos del registro usando los nombres de campo visibles en PITLANE." } }, required: ["table","fields"] }
      },
      {
        name: "actualizar_registro",
        description: "Actualiza campos de un registro existente en Notion. Primero buscá el registro y verificá que sea el correcto. No borres registros, no publiques vehículos ni envíes mensajes.",
        parameters: { type: "OBJECT", properties: { table: { type: "STRING", enum: WORKSPACE_TABLES }, recordId: { type: "STRING" }, fields: { type: "OBJECT" } }, required: ["table","recordId","fields"] }
      }
    ]
  }];
  const systemInstruction = [
    "Sos Jarvis, el agente operativo del Workspace de PITLANE. No sos un simple chatbot.",
    "Respondé en español argentino natural y en frases breves, aptas para voz.",
    "Tenés acceso a los módulos de Notion: expedientes de vehículos, clientes, inspecciones, documentos, conversaciones y seguimiento, interesados, referencias de mercado, operaciones, historial, ideas y tareas.",
    "Para preguntas de datos operativos, consultá las herramientas antes de responder. Nunca inventes resultados.",
    "Cuando el usuario pida explícitamente crear o modificar un dato, ejecutá la acción en Notion. Para modificar, buscá primero el registro exacto y usá su ID real. Después confirmá qué cambió.",
    "Si la identidad del registro es ambigua, preguntá cuál es antes de modificarlo. Si falta un valor obligatorio, preguntá solo por ese dato.",
    "No elimines registros, no envíes mensajes externos, no publiques vehículos, no apruebes captaciones ni cambies a Aprobado para publicar sin autorización expresa inequívoca.",
    "Google Sheets se consulta desde el catálogo publicado. Solo ejecutá actualizar_catalogo si el puente de escritura responde correctamente; nunca afirmes un cambio si no hay confirmación del puente.",
    "No digas que una acción se completó si la herramienta devolvió un error o no se ejecutó."
  ].join("\n");
  const contents = history.map(item => ({ role: item.role === "assistant" ? "model" : "user", parts: [{ text: item.content }] }));
  contents.push({ role: "user", parts: [{ text: transcript }] });
  let response = await geminiGenerate(contents, { systemInstruction, tools });
  const usedTools = [], results = [];
  for (let round = 0; round < 4; round++) {
    const modelContent = candidateContent(response);
    const calls = (modelContent.parts || []).filter(part => part.functionCall).map(part => part.functionCall);
    if (!calls.length) return { answer: candidateText(response), tools: usedTools, toolResults: results };
    contents.push(modelContent);
    const functionResponses = [];
    for (const call of calls.slice(0, 3)) {
      const args = call.args || {};
      let result;
      try {
        if (call.name === "listar_pendientes") result = await listarPendientes();
        else if (call.name === "consultar_catalogo") result = await consultarCatalogo(args.query || "");\n        else if (call.name === "actualizar_catalogo") result = await actualizarCatalogo(args.id, args.fields || {});
        else if (call.name === "buscar_registros") result = await buscarRegistros(args.table, args.query || "");
        else if (call.name === "crear_registro") result = await crearRegistro(args.table, args.fields || {});
        else if (call.name === "actualizar_registro") result = await actualizarRegistro(args.table, args.recordId, args.fields || {});
        else result = { error: "Herramienta no disponible." };
      } catch (error) {
        result = { error: error.message || "No se pudo completar la operación." };
      }
      usedTools.push(call.name);
      results.push({ tool: call.name, result });
      functionResponses.push({ functionResponse: { name: call.name, response: { result } } });
    }
    contents.push({ role: "user", parts: functionResponses });
    response = await geminiGenerate(contents, { systemInstruction, tools });
  }
  return { answer: candidateText(response) || "La consulta superó el límite de pasos de esta versión.", tools: usedTools, toolResults: results };
}

module.exports = async function (req, res) {
  if (!validSession(req)) return json(res, 401, { error: "Sesión vencida. Volvé a ingresar." });
  if (req.method === "GET") {
    const missing = [];
    if (!process.env.GEMINI_API_KEY) missing.push("GEMINI_API_KEY");
    if (!process.env.NOTION_API_KEY) missing.push("NOTION_API_KEY");
    return json(res, 200, { configured: missing.length === 0, missing });
  }
  if (req.method !== "POST") return json(res, 405, { error: "Método no permitido." });
  if (!process.env.GEMINI_API_KEY) return json(res, 503, { error: "Falta configurar GEMINI_API_KEY en Vercel." });
  if (!process.env.NOTION_API_KEY) return json(res, 503, { error: "Falta configurar NOTION_API_KEY con permisos de lectura y escritura para el Workspace." });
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
