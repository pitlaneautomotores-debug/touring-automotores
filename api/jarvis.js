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
async function geminiGenerate(contents, options = {}, req) {
  const proxy = String(process.env.JARVIS_GEMINI_PROXY_URL || "").trim();
  if (!proxy) throw new Error("Falta configurar JARVIS_GEMINI_PROXY_URL en Vercel.");
  const response = await fetch(proxy, {
    method: "POST",
    headers: { cookie: req?.headers?.cookie || "", "Content-Type": "application/json" },
    body: JSON.stringify({
      model: geminiModel(),
      contents,
      ...(options.systemInstruction ? { systemInstruction: { parts: [{ text: options.systemInstruction }] } } : {}),
      ...(options.tools ? { tools: options.tools } : {}),
      generationConfig: { temperature: 0.25, maxOutputTokens: 500 }
    }),
    signal: AbortSignal.timeout(55000)
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body.error || "Gemini no pudo procesar la solicitud.");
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
async function transcribe(audioBase64, mimeType, req) {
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
  }], {}, req);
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
    if (["Aprobado para publicar","Publicado"].includes(fields["Estado del proceso"])) return { error: "Primero creá y aprobá el expediente; luego registrá DOC-02 y el código comercial." };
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
  let assignedCode = "";
  if (table === "vehicles") {
    const current = await workspaceData.notion("pages/" + recordId);
    const currentStatus = current.properties?.["Estado comercial"]?.status?.name || "";
    const nextStatus = fields?.["Estado del proceso"] || currentStatus;
    const authorization = fields?.["Autorización de publicación"] !== undefined
      ? Boolean(fields["Autorización de publicación"])
      : Boolean(current.properties?.["Autorización de publicación"]?.checkbox);
    const currentCode = current.properties?.["Código comercial"]?.rich_text?.map(item => item.plain_text || "").join("") || "";
    let commercialCode = fields?.["Código PL definitivo"] || currentCode;
    const codeStatuses = ["Captación aprobada","Aprobado para publicar","Publicado","En negociación","Reservado","Transferencia en curso","Entregado / cerrado","Vendido"];
    if (!commercialCode && codeStatuses.includes(nextStatus)) {
      commercialCode = await workspaceData.nextCommercialCode();
      Object.assign(properties, workspaceData.buildProperties("vehicles", { "Código PL definitivo": commercialCode }));
      assignedCode = commercialCode;
    }
    if (fields?.["Código PL definitivo"] && !codeStatuses.includes(nextStatus)) return { error: "Primero aprobá la captación; recién entonces se asigna el código comercial." };
    if (["Aprobado para publicar","Publicado"].includes(nextStatus) && !authorization) return { error: "Falta registrar la autorización expresa de publicación (DOC-02). No se cambió el estado." };
    if (["Aprobado para publicar","Publicado"].includes(nextStatus) && !commercialCode) return { error: "Falta el código comercial del expediente." };
    if (nextStatus === "Aprobado para publicar" && !["Captación aprobada","Aprobado para publicar"].includes(currentStatus)) return { error: "Primero debe estar en Captación aprobada." };
    if (nextStatus === "Publicado" && !["Aprobado para publicar","Publicado"].includes(currentStatus)) return { error: "Solo podés marcarlo como publicado si ya está Aprobado para publicar. Jarvis no publica el anuncio en la web." };
  }
  const page = await workspaceData.notion("pages/" + recordId, { method: "PATCH", body: JSON.stringify({ properties }) });
  return { actualizado: true, modulo: table, id: page.id, url: page.url, ...(assignedCode ? { codigoComercial: assignedCode } : {}) };
}
async function inboxRequest(path, req, options = {}) {
  const response = await fetch("https://pitlane-bot.vercel.app/api/" + path, {
    ...options,
    headers: { cookie: req?.headers?.cookie || "", accept: "application/json", ...(options.headers || {}) },
    cache: "no-store",
    signal: AbortSignal.timeout(15000)
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "El Inbox no pudo completar la consulta.");
  return body;
}
async function buscarConversaciones(query, req) {
  const data = await inboxRequest("inbox-data", req);
  const term = String(query || "").toLocaleLowerCase("es-AR").trim();
  const leads = (data.leads || []).filter(item => [item.nombre,item.tel,item.canal,item.interes,item.ultimo_mensaje].join(" ").toLocaleLowerCase("es-AR").includes(term));
  return { total: leads.length, conversaciones: leads.slice(0,15).map(item => ({ id:item.id,nombre:item.nombre,telefono:item.tel,canal:item.canal,interes:item.interes,ultimoMensaje:item.ultimo_mensaje,fecha:item.creado })) };
}
async function consultarMensajes(leadId, req) {
  if (!leadId) return { error: "Necesito el ID de la conversación." };
  const data = await inboxRequest("inbox-data?lead_id=" + encodeURIComponent(leadId), req);
  return { mensajes: (data.messages || []).slice(-30).map(message => ({ direccion:message.direccion,texto:message.texto,fecha:message.creado })) };
}
function confirmedExternalSend(transcript, history) {
  const previous = [...(history || [])].reverse().find(item => item.role === "assistant")?.content || "";
  const asked = /confirm[aá]s|lo env[ií]o|lo mando|quer[eé]s que lo env[ií]e|¿env[ií]o/i.test(previous);
  const answer = String(transcript || "").trim().toLocaleLowerCase("es-AR").normalize("NFD").replace(/[\u0300-\u036f]/g,"");
  return asked && /^(si|confirmo|confirmado|dale|mandalo|envialo|de acuerdo|si,? envialo|si,? mandalo)[.! ]*$/.test(answer);
}
async function enviarRespuesta(leadId, texto, req, transcript, history) {
  if (!confirmedExternalSend(transcript, history)) return { requiere_confirmacion:true,error:"Antes de enviar, mostrá el texto y pedí confirmación verbal. No se envió ningún mensaje." };
  if (!leadId || !texto) return { error:"Falta la conversación o el texto de respuesta." };
  const result = await inboxRequest("inbox-send", req, { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({lead_id:String(leadId),texto:String(texto).trim()}) });
  return { enviado:true,conversacion:String(leadId),resultado:result };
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

async function respond(transcript, history, req) {
  const tools = [{
    functionDeclarations: [
      {
        name: "buscar_conversaciones",
        description: "Busca contactos y conversaciones del Inbox multicanal por nombre, teléfono, canal o interés.",
        parameters: { type: "OBJECT", properties: { query: { type: "STRING" } }, required: ["query"] }
      },
      {
        name: "consultar_mensajes",
        description: "Consulta el historial de mensajes de una conversación del Inbox usando su ID.",
        parameters: { type: "OBJECT", properties: { lead_id: { type: "STRING" } }, required: ["lead_id"] }
      },
      {
        name: "enviar_respuesta",
        description: "Envía una respuesta por el canal de origen. SOLO ejecutar después de mostrar el texto al usuario y de que, en un turno posterior, confirme claramente que lo envíes. No ejecutar con el primer pedido.",
        parameters: { type: "OBJECT", properties: { lead_id: { type: "STRING" }, texto: { type: "STRING" } }, required: ["lead_id","texto"] }
      },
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
        name: "actualizar_catalogo",
        description: "Actualiza un vehículo existente directamente en la planilla Google Sheets. Primero consultá el catálogo para obtener el ID exacto. Solo usala si el usuario pidió expresamente el cambio. Campos: marca, modelo, version, anio, kilometros, precio, moneda, caja, descripcion.",
        parameters: { type: "OBJECT", properties: { id: { type: "STRING" }, fields: { type: "OBJECT" } }, required: ["id","fields"] }
      },
      {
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
        description: "Actualiza campos de un registro existente en Notion. Primero buscá el registro y verificá que sea el correcto. No borres registros ni publiques anuncios; el cambio a Publicado solo registra un anuncio que el usuario confirma que ya está visible. La autorización debe existir en DOC-02.",
        parameters: { type: "OBJECT", properties: { table: { type: "STRING", enum: WORKSPACE_TABLES }, recordId: { type: "STRING" }, fields: { type: "OBJECT" } }, required: ["table","recordId","fields"] }
      }
    ]
  }];
  const systemInstruction = [
    "Sos Jarvis, el agente operativo del Workspace de PITLANE. No sos un simple chatbot.",
    "Respondé en español argentino natural y en frases breves, aptas para voz.",
    "También tenés acceso al Inbox multicanal de PITLANE: podés buscar conversaciones y consultar mensajes.",
    "Tenés acceso a los módulos de Notion: expedientes de vehículos, clientes, inspecciones, documentos, conversaciones y seguimiento, interesados, referencias de mercado, operaciones, historial, ideas y tareas.",
    "Para preguntas de datos operativos, consultá las herramientas antes de responder. Nunca inventes resultados.",
    "Cuando el usuario pida explícitamente crear o modificar un dato, ejecutá la acción en Notion. Para modificar, buscá primero el registro exacto y usá su ID real. Al aprobar una captación, asigná automáticamente el siguiente código PL disponible. Después confirmá qué cambió.",
    "Si la identidad del registro es ambigua, preguntá cuál es antes de modificarlo. Si falta un valor obligatorio, preguntá solo por ese dato.",
    "No elimines registros ni publiques anuncios en la web. Solo podés marcar el estado como Publicado si el usuario confirma que el anuncio ya está visible. No marques autorización de publicación salvo que el usuario confirme que DOC-02 está firmado o el archivo se haya cargado. Para enviar un mensaje externo, primero redactá el texto y preguntá si lo enviás; solo ejecutá enviar_respuesta si el usuario confirma claramente en el turno siguiente. No apruebes captaciones ni cambies a Aprobado para publicar sin autorización expresa inequívoca.",
    "Google Sheets se consulta desde el catálogo publicado. Solo ejecutá actualizar_catalogo si el puente de escritura responde correctamente; nunca afirmes un cambio si no hay confirmación del puente.",
    "No digas que una acción se completó si la herramienta devolvió un error o no se ejecutó."
  ].join("\n");
  const contents = history.map(item => ({ role: item.role === "assistant" ? "model" : "user", parts: [{ text: item.content }] }));
  contents.push({ role: "user", parts: [{ text: transcript }] });
  let response = await geminiGenerate(contents, { systemInstruction, tools }, req);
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
        if (call.name === "buscar_conversaciones") result = await buscarConversaciones(args.query || "", req);
        else if (call.name === "consultar_mensajes") result = await consultarMensajes(args.lead_id, req);
        else if (call.name === "enviar_respuesta") result = await enviarRespuesta(args.lead_id, args.texto, req, transcript, history);
        else if (call.name === "listar_pendientes") result = await listarPendientes();
        else if (call.name === "consultar_catalogo") result = await consultarCatalogo(args.query || "");
        else if (call.name === "actualizar_catalogo") result = await actualizarCatalogo(args.id, args.fields || {});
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
    response = await geminiGenerate(contents, { systemInstruction, tools }, req);
  }
  return { answer: candidateText(response) || "La consulta superó el límite de pasos de esta versión.", tools: usedTools, toolResults: results };
}

module.exports = async function (req, res) {
  if (!validSession(req)) return json(res, 401, { error: "Sesión vencida. Volvé a ingresar." });
  if (req.method === "GET") {
    const missing = [];
    if (!process.env.JARVIS_GEMINI_PROXY_URL) missing.push("JARVIS_GEMINI_PROXY_URL");
    if (!process.env.NOTION_API_KEY) missing.push("NOTION_API_KEY");
    const sheetsWritable = Boolean(process.env.JARVIS_SHEETS_WRITE_URL && process.env.JARVIS_SHEETS_WRITE_SECRET);
    return json(res, 200, { configured: missing.length === 0, missing, capabilities: { notion: process.env.NOTION_API_KEY ? "read-write" : "not-configured", googleSheets: sheetsWritable ? "read-write" : "read-only", inbox: "read-write" } });
  }
  if (req.method !== "POST") return json(res, 405, { error: "Método no permitido." });
  if (!process.env.JARVIS_GEMINI_PROXY_URL) return json(res, 503, { error: "Falta configurar JARVIS_GEMINI_PROXY_URL en Vercel." });
  if (!process.env.NOTION_API_KEY) return json(res, 503, { error: "Falta configurar NOTION_API_KEY con permisos de lectura y escritura para el Workspace." });
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const transcript = body.transcript ? String(body.transcript).trim() : await transcribe(String(body.audioBase64 || ""), String(body.mimeType || ""), req);
    if (!transcript) return json(res, 422, { error: "No se detectó voz en el audio." });
    const history = readHistory(req);
    const result = await respond(transcript, history, req);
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
