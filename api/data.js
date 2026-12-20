const { validSession, json } = require("./_lib/auth");

const NOTION_VERSION = "2026-12-01";
const SOURCES = {
  vehicles: "439c772f-057f-8108-a8b1-000bf262bcc3",
  clients: "439c772f-057f-81a0-aa74-000b7fab774e",
  inspections: "43ac772f-057f-8174-a622-000b3c8cb011",
  documents: "439c772f-057f-81f6-b075-000b0e130ec7",
  followup: "439c772f-057f-8110-8362-000b8039b253",
  leads: "43ac772f-057f-8141-8d6a-000b300d3254",
  market: "43ac772f-057f-8186-8e09-000b5df792c7",
  operations: "43ac772f-057f-81ff-ac16-000b38700d33",
  history: "43ac772f-057f-8175-a452-000b84872cbd",
  ideas: "439c772f-057f-8179-a98b-000bf7646fae",
  tasks: "439c772f-057f-817b-bc90-000bbbc7866d",
  quotes: "43cc772f-057f-812d-94b2-000bdc1db5f5",
  channels: "43cc772f-057f-8109-8ca0-000b23fc9aee"
};

const MAP = {
  vehicles: {
    "Expediente": ["Vehículo", "title"],
    "Estado del proceso": ["Estado comercial", "status"],
    "Código PL definitivo": ["Código comercial", "text"],
    "Honorarios Pitlane": ["Honorarios", "number"],
    "Fecha de apertura": ["Fecha de captación", "date"],
    "Responsable Pitlane": ["Responsable Pitlane", "text"],
    "Origen del contacto": ["Origen del contacto", "text"],
    "Motivo de venta": ["Motivo de venta", "text"],
    "Cliente": ["Propietario", "relation"],
    "DNI / CUIT": [null, "text"],
    "Teléfono": [null, "phone_number"],
    "Email": [null, "email"],
    "¿Es titular registral?": ["¿Es titular registral?", "select"],
    "Marca": ["Marca", "text"],
    "Modelo": ["Modelo", "text"],
    "Versión": ["Versión", "text"],
    "Tipo": ["Tipo", "select"],
    "Ficha pública": ["Ficha pública", "url"],
    "Año": ["Año", "number"],
    "Fecha de patentamiento": ["Fecha de patentamiento", "date"],
    "Patente": ["Dominio", "text"],
    "Número de chasis": ["Número de chasis", "text"],
    "Número de motor": ["Número de motor", "text"],
    "Kilometraje": ["Kilometraje", "number"],
    "Combustible": ["Combustible", "select"],
    "Transmisión": ["Transmisión", "select"],
    "Tracción": ["Tracción", "text"],
    "Color": ["Color", "text"],
    "Equipamiento": ["Equipamiento", "text"],
    "Precio pretendido por propietario": ["Neto pretendido", "number"],
    "Precio estimado de mercado": ["Precio estimado de mercado", "number"],
    "Modalidad de honorarios": ["Modalidad de honorarios", "select"],
    "Honorarios Pitlane (%)": ["Honorarios Pitlane (%)", "number"],
    "Neto pretendido": ["Neto pretendido", "number"],
    "Precio de publicación propuesto": ["Precio de publicación propuesto", "number"],
    "Fecha de publicación": ["Fecha de publicación", "date"],
    "Canales de publicación": ["Canales de publicación", "multi_select"],
    "Enlaces a publicaciones": ["Enlaces a publicaciones", "text"],
    "Condiciones / margen autorizado": ["Condiciones / margen autorizado", "text"],
    "Resumen de evaluación": ["Resumen de evaluación", "text"],
    "Pendientes principales": ["Pendientes principales", "text"],
    "Notas internas": ["Notas internas", "text"],
    "Autorización de publicación": ["Autorización de publicación", "checkbox"],
    "Fotos": ["Fotos", "files"],
    "Link de referencia": ["Link de referencia", "url"],
    "Estado de captación": ["Estado de captación", "select"],
    "Número de chasis": ["Número de chasis", "text"],
    "Número de motor": ["Número de motor", "text"],
    "Ubicación actual": ["Ubicación física", "text"],
    "Fecha de patentamiento": ["Fecha de patentamiento", "date"],
    "Motivo de venta": ["Motivo de venta", "text"],
    "Tipo de operación": ["Tipo de operación", "select"],
    "Equipamiento": ["Equipamiento", "text"],
    "Nombre propietario": ["Nombre propietario", "text"],
    "DNI / CUIT propietario": ["DNI / CUIT propietario", "text"],
    "Teléfono propietario": ["Teléfono propietario", "phone_number"],
    "Email propietario": ["Email propietario", "email"],
    "Relación con vehículo": ["Relación con vehículo", "text"],
    "Medio preferido contacto": ["Medio preferido contacto", "select"],
    "Tipo de operación": ["Tipo de operación", "select"],
    "Km observados ingreso": ["Km observados ingreso", "number"],
    "Ubicación física": ["Ubicación física", "text"],
    "Estado físico general": ["Estado físico general", "select"],
    "Tasación mínima mercado": ["Tasación mínima mercado", "number"],
    "Tasación máxima mercado": ["Tasación máxima mercado", "number"],
    "Neto mínimo propietario": ["Neto mínimo propietario", "number"],
    "Comisión %": ["Comisión %", "number"],
    "Precio mínimo autorizado": ["Precio mínimo autorizado", "number"],
    "Precio publicado": ["Precio publicado", "number"],
    "Gastos estimados Pitlane": ["Gastos estimados Pitlane", "number"],
    "Comisión estimada": ["Comisión estimada", "number"],
    "Margen estimado": ["Margen estimado", "number"],
    "Próxima acción": ["Próxima acción", "text"],
    "Fecha próxima acción": ["Fecha próxima acción", "date"],
    "Observaciones captación": ["Observaciones captación", "text"]
  },
  clients: {
    "Cliente": ["Cliente", "title"], "DNI / CUIT": ["DNI / CUIT", "text"],
    "Teléfono": ["Teléfono", "phone_number"], "Email": ["Email", "email"],
    "Domicilio": ["Domicilio", "text"], "Localidad": ["Localidad", "text"],
    "Condición frente al vehículo": ["Condición frente al vehículo", "select"],
    "Observaciones del cliente": ["Observaciones", "text"], "Canal de origen": ["Canal de origen", "select"],
    "Tipo de cliente": ["Tipo de cliente", "select"], "Estado": ["Estado", "status"],
    "Expedientes": ["Vehículos", "relation"]
  },
  inspections: {
    "Registro de inspección": ["Registro de inspección", "title"], "Fecha": ["Fecha", "date"],
    "Área": ["Área", "select"], "Elemento revisado": ["Elemento revisado", "text"],
    "Estado": ["Estado", "select"], "Origen del dato": ["Origen del dato", "select"],
    "Detalle / observación": ["Detalle / observación", "text"], "Responsable": ["Responsable", "text"],
    "Vehículo": ["Vehículo", "relation"], "Foto / evidencia": ["Foto / evidencia", "files"]
  },
  documents: {
    "Documento / consulta": ["Documento", "title"], "Tipo": ["Tipo de documento", "select"],
    "Estado": ["Estado", "status"], "Fecha de solicitud": ["Fecha de solicitud", "date"],
    "Fecha de recepción": ["Fecha de recepción", "date"], "Fecha del documento": ["Fecha del documento", "date"], "Vencimiento": ["Vencimiento", "date"],
    "Observaciones": ["Observaciones", "text"], "Vehículo": ["Vehículo", "relation"],
    "Cliente": ["Cliente", "relation"], "Archivo": ["Archivo", "files"]
  },
  followup: {
    "Actividad": ["Conversación", "title"], "Fecha y hora": ["Último mensaje", "date"],
    "Tipo": ["Tipo", "select"], "Canal": ["Canal", "select"],
    "Resultado / detalle": ["Resumen", "text"], "Próxima acción": ["Acción siguiente", "text"],
    "Fecha próxima acción": ["Próxima acción", "date"], "Acción siguiente": ["Acción siguiente", "text"], "Fecha límite": ["Fecha límite", "date"],
    "Estado de tarea": ["Estado", "status"], "Responsable": ["Responsable", "text"],
    "Vehículo": ["Vehículo", "relation"], "Cliente": ["Cliente", "relation"],
    "ID externo": ["ID externo", "text"], "Respuesta pendiente": ["Respuesta pendiente", "text"]
  },
  leads: {
    "Interesado": ["Interesado", "title"], "Teléfono": ["Teléfono", "phone_number"],
    "Email": ["Email", "email"], "Fecha de ingreso": ["Fecha de ingreso", "date"],
    "Origen": ["Origen", "select"], "Estado comercial": ["Estado comercial", "select"],
    "Oferta": ["Oferta", "number"], "Forma de pago": ["Forma de pago", "text"],
    "Observaciones": ["Observaciones", "text"], "Próximo seguimiento": ["Próximo seguimiento", "date"],
    "Vehículo": ["Vehículo", "relation"]
  },
  market: {
    "Referencia": ["Referencia", "title"], "Fuente": ["Fuente", "select"], "URL": ["URL", "url"],
    "Precio publicado": ["Precio publicado", "number"], "Año": ["Año", "number"],
    "Kilometraje": ["Kilometraje", "number"], "Fecha de consulta": ["Fecha de consulta", "date"],
    "Comparabilidad / diferencias": ["Comparabilidad / diferencias", "text"],
    "Observaciones": ["Observaciones", "text"], "Vehículo": ["Vehículo", "relation"]
  },
  operations: {
    "Operación": ["Operación", "title"], "Vehículo": ["Vehículo", "relation"],
    "Comprador": ["Comprador", "text"], "Teléfono comprador": ["Teléfono comprador", "phone_number"],
    "Fecha de operación": ["Fecha de operación", "date"], "Precio final de venta": ["Precio final de venta", "number"],
    "Importe al propietario": ["Importe al propietario", "number"], "Honorarios Pitlane": ["Honorarios Pitlane", "number"],
    "Gastos asociados": ["Gastos asociados", "number"], "Modalidad de pago": ["Modalidad de pago", "text"],
    "Estado del pago": ["Estado del pago", "select"], "Documentación de cierre": ["Documentación de cierre", "files"], "Observaciones": ["Observaciones", "text"]
  },
  history: {
    "Evento": ["Evento", "title"], "Vehículo": ["Vehículo", "relation"],
    "Fecha y hora": ["Fecha y hora", "date"], "Etapa": ["Etapa", "select"],
    "Detalle": ["Detalle", "text"], "Responsable": ["Responsable", "text"]
  },
  ideas: {
    "Idea / pieza": ["Idea / pieza", "title"], "Estado": ["Estado", "status"],
    "Formato": ["Formato", "select"], "Hook / enfoque": ["Hook / enfoque", "text"],
    "Pilar": ["Pilar", "select"], "Próxima acción": ["Próxima acción", "text"]
  },
  tasks: {
    "Actividad": ["Actividad", "title"], "Activa": ["Activa", "checkbox"],
    "Estado": ["Estado", "status"], "Prioridad": ["Prioridad", "select"],
    "Área": ["Área", "select"], "Fecha objetivo": ["Fecha objetivo", "date"],
    "Duración (min)": ["Duración (min)", "number"], "Resultado esperado": ["Resultado esperado", "text"]
  },
  quotes: {
    "Presupuesto": ["Presupuesto", "title"], "Cliente": ["Cliente", "text"], "Teléfono": ["Teléfono", "phone_number"],
    "Vehículo": ["Vehículo", "relation"], "Fecha de emisión": ["Fecha de emisión", "date"], "Vigencia hasta": ["Vigencia hasta", "date"],
    "Precio ofrecido": ["Precio ofrecido", "number"], "Neto propietario": ["Neto propietario", "number"],
    "Honorarios Pitlane": ["Honorarios Pitlane", "number"], "Modalidad de honorarios": ["Modalidad de honorarios", "select"],
    "Estado": ["Estado", "select"], "Condiciones": ["Condiciones", "text"], "Observaciones": ["Observaciones", "text"]
  },
  channels: {
    "Canal": ["Canal", "title"], "Estado": ["Estado", "select"], "Número de WhatsApp": ["Número de WhatsApp", "phone_number"],
    "URL de WhatsApp": ["URL de WhatsApp", "url"], "URL del sitio público": ["URL del sitio público", "url"],
    "Usuario / perfil": ["Usuario / perfil", "text"], "Instrucciones / notas": ["Instrucciones / notas", "text"], "Última revisión": ["Última revisión", "date"]
  }
};

function notionToken() { return String(process.env.NOTION_API_KEY || "").trim(); }
async function notion(path, options = {}) {
  const token = notionToken();
  if (!token) {
    const error = new Error("Falta NOTION_API_KEY en Vercel Preview. El Workspace todavía no tiene una integración interna con permisos de lectura y escritura.");
    error.status = 503;
    throw error;
  }
  const response = await fetch("https://api.notion.com/v1/" + path, {
    ...options,
    headers: {
      Authorization: "Bearer " + token,
      "Notion-Version": NOTION_VERSION,
      "Content-Type": "application/json",
      ...(options.headers || {})
    },
    signal: options.signal || AbortSignal.timeout(15000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.message || data.error || "Error de Notion.");
    error.status = response.status;
    throw error;
  }
  return data;
}
function textValue(value) {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(x => x.plain_text || x.text?.content || "").join("");
  return "";
}
function readValue(property, type) {
  if (!property) return type === "relation" || type === "files" ? [] : "";
  switch (type) {
    case "title": return textValue(property.title);
    case "text": return textValue(property.rich_text);
    case "number": return property.number ?? "";
    case "select": return property.select?.name || "";
    case "multi_select": return (property.multi_select || []).map(item => item.name).join(", ");
    case "status": return property.status?.name || "";
    case "date": return property.date?.start || "";
    case "checkbox": return Boolean(property.checkbox);
    case "relation": return (property.relation || []).map(x => x.id);
    case "url": return property.url || "";
    case "email": return property.email || "";
    case "phone_number": return property.phone_number || "";
    case "files": return (property.files || []).map(file => ({ id: file.id, filename: file.name || "", url: file.file?.url || file.external?.url || "" }));
    case "auto_increment_id": return property.unique_id ? String(property.unique_id.prefix || "") + String(property.unique_id.number || "") : "";
    default: return "";
  }
}
function writeValue(type, value) {
  if (type === "title" || type === "text") {
    const key = type === "title" ? "title" : "rich_text";
    const content = String(value ?? "").slice(0, 2000);
    return { [key]: content ? [{ type: "text", text: { content } }] : [] };
  }
  if (type === "number") return { number: value === "" || value === null ? null : Number(value) };
  if (type === "select" || type === "status") return { [type]: value ? { name: String(value) } : null };
  if (type === "multi_select") { const values = Array.isArray(value) ? value : String(value || "").split(/[,;]+/); return { multi_select: values.map(item => String(item).trim()).filter(Boolean).map(name => ({ name })) }; }
  if (type === "date") return { date: value ? { start: String(value) } : null };
  if (type === "checkbox") return { checkbox: Boolean(value) };
  if (type === "files") return { files: (Array.isArray(value) ? value : []).filter(file => file?.url).map(file => ({ type: "external", name: String(file.filename || "archivo"), external: { url: String(file.url) } })) };
  if (type === "relation") {
    const ids = (Array.isArray(value) ? value : value ? [value] : []).map(String).filter(x => /^[0-9a-f-]{32,36}$/i.test(x));
    return { relation: ids.map(id => ({ id })) };
  }
  if (type === "url" || type === "email" || type === "phone_number") return { [type]: value ? String(value) : null };
  return null;
}
function buildProperties(table, fields) {
  const properties = {};
  const map = MAP[table];
  for (const [legacyName, value] of Object.entries(fields || {})) {
    const spec = map[legacyName];
    if (!spec || !spec[0] || value === undefined) continue;
    const [name, type] = spec;
    let normalizedValue = legacyName === "Honorarios Pitlane (%)" && Number(value) > 1 ? Number(value) / 100 : value;
    if (table === "leads" && legacyName === "Estado comercial") normalizedValue = ({ "Visita": "Visitó / inspeccionó", "Vendido": "Cerrado", "Perdido": "Descartado" })[String(value)] || value;
    if (value === null || value === "") {
      if (type === "number") properties[name] = { number: null };
      else if (type === "date") properties[name] = { date: null };
      else if (type === "relation") properties[name] = { relation: [] };
      else if (type === "select" || type === "status") properties[name] = { [type]: null };
      else if (type === "multi_select") properties[name] = { multi_select: [] };
      else if (type === "url" || type === "email" || type === "phone_number") properties[name] = { [type]: null };
      else if (type === "text" || type === "title") properties[name] = writeValue(type, "");
      continue;
    }
    const property = writeValue(type, normalizedValue);
    if (property) properties[name] = property;
  }
  return properties;
}
function toRecord(page, table, relationNames = {}) {
  const map = MAP[table], properties = page.properties || {}, fields = {};
  for (const [legacyName, [notionName, type]] of Object.entries(map)) {
    if (!notionName) continue;
    const value = readValue(properties[notionName], type);
    fields[legacyName] = value;
  }
  if (table === "leads") fields["Estado comercial"] = ({ "Visitó / inspeccionó": "Visita", "Cerrado": "Vendido", "Descartado": "Perdido" })[fields["Estado comercial"]] || fields["Estado comercial"];
  if (table === "vehicles") {
    const ownerIds = fields.Cliente || [];
    const owner = ownerIds.length ? relationNames[ownerIds[0]] : null;
    fields["Propietario / contacto"] = owner?.title || "";
    fields["DNI / CUIT"] = owner?.dni || "";
    fields["Teléfono"] = owner?.telefono || "";
    fields.Email = owner?.email || "";
    if (fields["Honorarios Pitlane (%)"] !== "" && fields["Honorarios Pitlane (%)"] != null) fields["Honorarios Pitlane (%)"] = Number(fields["Honorarios Pitlane (%)"]) * 100;
    fields["Código PIT"] = readValue(properties["Código PIT"], "auto_increment_id");
    fields["Autorización de publicación"] = readValue(properties["Autorización de publicación"], "checkbox");
    fields["Fotos"] = readValue(properties["Fotos"], "files");
  }
  if (table === "clients") {
    fields["Fecha de alta"] = page.created_time || "";
    fields["Expedientes"] = fields.Expedientes || [];
  }
  if (table === "documents") fields.Archivo = readValue(properties.Archivo, "files");
  return { id: page.id, createdTime: page.created_time, url: page.url, fields };
}
async function querySource(table) {
  const source = SOURCES[table];
  if (!source) throw new Error("Módulo no válido.");
  let results = [], cursor;
  do {
    const page = await notion("data_sources/" + source + "/query", {
      method: "POST",
      body: JSON.stringify({ page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) })
    });
    results = results.concat(page.results || []);
    cursor = page.has_more ? page.next_cursor : null;
  } while (cursor && results.length < 500);
  return results;
}
async function nextCommercialCode() {
  const pages = await querySource("vehicles");
  let highest = 0;
  for (const page of pages) {
    const code = textValue(page.properties?.["Código comercial"]?.rich_text).trim();
    const match = code.match(/^PL-(\d+)$/i);
    if (match) highest = Math.max(highest, Number(match[1]));
  }
  return "PL-" + String(highest + 1).padStart(4, "0");
}
async function relationTitleIndex() {
  const pages = await querySource("clients");
  const index = {};
  for (const page of pages) {
    const p = page.properties || {};
    index[page.id] = {
      title: textValue(p.Cliente?.title),
      dni: textValue(p["DNI / CUIT"]?.rich_text),
      telefono: p["Teléfono"]?.phone_number || "",
      email: p.Email?.email || "",
      domicilio: textValue(p.Domicilio?.rich_text),
      localidad: textValue(p.Localidad?.rich_text)
    };
  }
  return index;
}
function vehicleOwnerFields(fields) {
  const rawName = String(fields["Propietario / contacto"] || "").trim();
  const name = rawName.toLocaleLowerCase("es-AR") === "pendiente de identificar" ? "" : rawName;
  const dni = String(fields["DNI / CUIT"] || "").trim();
  const phone = String(fields["Teléfono"] || "").trim();
  const email = String(fields.Email || "").trim();
  if (!name && !dni && !phone && !email) return null;
  const origin = String(fields["Origen del contacto"] || "").trim();
  const validOrigins = ["WhatsApp","Instagram","Facebook","Referido","Web","Otro"];
  const titular = String(fields["¿Es titular registral?"] || "").trim();
  const result = { "Cliente": name || phone || dni || "Titular sin identificar" };
  if (dni) result["DNI / CUIT"] = dni;
  if (phone) result["Teléfono"] = phone;
  if (email) result.Email = email;
  if (titular === "Sí") result["Condición frente al vehículo"] = "Titular registral";
  else if (titular === "No") result["Condición frente al vehículo"] = "Pendiente";
  if (validOrigins.includes(origin)) result["Canal de origen"] = origin;
  return result;
}
async function syncVehicleOwner(vehicleId, fields, currentPage) {
  if (fields.Cliente && (Array.isArray(fields.Cliente) ? fields.Cliente.length : true)) return null;
  const ownerFields = vehicleOwnerFields(fields);
  if (!ownerFields) return null;
  let ownerId = currentPage?.properties?.Propietario?.relation?.[0]?.id || null;
  if (!ownerId) {
    const clients = await querySource("clients");
    const phone = String(fields["Teléfono"] || "").trim();
    const dni = String(fields["DNI / CUIT"] || "").trim();
    const match = clients.find(page => {
      const p = page.properties || {};
      const storedPhone = String(p["Teléfono"]?.phone_number || "").trim();
      const storedDni = textValue(p["DNI / CUIT"]?.rich_text).trim();
      return (phone && storedPhone === phone) || (dni && storedDni === dni);
    });
    ownerId = match?.id || null;
  }
  const clientProperties = buildProperties("clients", ownerFields);
  if (ownerId) {
    if (!String(fields["Propietario / contacto"] || "").trim()) delete clientProperties.Cliente;
    const existingClient = await notion("pages/" + ownerId);
    const existingVehicleIds = (existingClient.properties?.Vehículos?.relation || []).map(item => item.id);
    clientProperties.Vehículos = { relation: [...new Set([...existingVehicleIds, vehicleId])].map(id => ({ id })) };
    await notion("pages/" + ownerId, { method: "PATCH", body: JSON.stringify({ properties: clientProperties }) });
  } else {
    clientProperties["Tipo de cliente"] = { select: { name: "Propietario" } };
    clientProperties.Estado = { status: { name: "Potencial" } };
    if (!clientProperties["Condición frente al vehículo"]) clientProperties["Condición frente al vehículo"] = { select: { name: "Pendiente" } };
    if (!clientProperties["Canal de origen"]) clientProperties["Canal de origen"] = { select: { name: "Otro" } };
    clientProperties.Vehículos = { relation: [{ id: vehicleId }] };
    const createdClient = await notion("pages", {
      method: "POST",
      body: JSON.stringify({ parent: { type: "data_source_id", data_source_id: SOURCES.clients }, properties: clientProperties })
    });
    ownerId = createdClient.id;
  }
  await notion("pages/" + vehicleId, {
    method: "PATCH",
    body: JSON.stringify({ properties: { Propietario: { relation: [{ id: ownerId }] } } })
  });
  return ownerId;
}

module.exports = async function(req, res) {
  if (!validSession(req)) return json(res, 401, { error: "Sesión vencida. Volvé a ingresar." });
  if (!["GET", "POST", "PATCH", "DELETE"].includes(req.method)) return json(res, 405, { error: "Método no permitido." });
  try {
    const table = String(req.query?.table || "");
    if (!SOURCES[table]) return json(res, 400, { error: "Módulo no válido." });
    if (req.method === "DELETE") return json(res, 405, { error: "El archivo no permite borrado irreversible. Cambiá el estado o archivá el registro desde Notion." });
    if (req.method === "GET") {
      const pages = await querySource(table);
      const names = table === "vehicles" ? await relationTitleIndex() : {};
      return json(res, 200, { records: pages.map(page => toRecord(page, table, names)), source: "Notion", total: pages.length });
    }
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const fields = body.fields && typeof body.fields === "object" ? body.fields : {};
    const properties = buildProperties(table, fields);
    if (!Object.keys(properties).length) return json(res, 400, { error: "Completá al menos un campo válido." });
    let result, currentPage = null, ownerWarning = null;
    if (table === "vehicles" && req.method === "PATCH") {
      const recordId = String(body.recordId || "");
      if (!/^[0-9a-f-]{32,36}$/i.test(recordId)) return json(res, 400, { error: "Identificador de registro inválido." });
      currentPage = await notion("pages/" + recordId);
    }
    if (table === "vehicles") {
      const currentStatus = currentPage?.properties?.["Estado comercial"]?.status?.name || "";
      const status = fields["Estado del proceso"] || currentStatus || "En evaluación";
      const authorization = fields["Autorización de publicación"] !== undefined
        ? Boolean(fields["Autorización de publicación"])
        : Boolean(currentPage?.properties?.["Autorización de publicación"]?.checkbox);
      let commercialCode = fields["Código PL definitivo"] || readValue(currentPage?.properties?.["Código comercial"], "text");
      if (!commercialCode && ["Captación aprobada","Aprobado para publicar","Publicado","En negociación","Reservado","Transferencia en curso","Entregado / cerrado","Vendido"].includes(status)) { commercialCode = await nextCommercialCode(); properties["Código comercial"] = writeValue("text", commercialCode); }
      const codeStatuses = ["Captación aprobada", "Aprobado para publicar", "Publicado", "En negociación", "Reservado", "Transferencia en curso", "Entregado / cerrado", "Vendido"];
      if (fields["Código PL definitivo"] && !codeStatuses.includes(status)) return json(res, 400, { error: "El código comercial solo se asigna después de aprobar la captación." });
      if (["Aprobado para publicar","Publicado"].includes(status) && !authorization) return json(res, 400, { error: "No se puede avanzar sin autorización expresa de publicación registrada (DOC-02)." });
      if (["Aprobado para publicar","Publicado"].includes(status) && !commercialCode) return json(res, 400, { error: "Primero asigná el código comercial después de aprobar la captación." });
      if (status === "Aprobado para publicar" && !["Captación aprobada","Aprobado para publicar"].includes(currentStatus)) return json(res, 400, { error: "Primero debe estar en Captación aprobada." });
      if (status === "Publicado" && !["Aprobado para publicar","Publicado"].includes(currentStatus)) return json(res, 400, { error: "Solo se puede marcar como publicado después de Aprobado para publicar. Esto no publica el vehículo en la web." });
      if (req.method === "POST") {
        if (!["En evaluación","No captado"].includes(status)) return json(res, 400, { error: "Todo expediente nuevo empieza en evaluación. La aprobación se registra después de inspeccionar." });
        if (!fields.Expediente || !fields.Marca || !fields.Modelo) return json(res, 400, { error: "Expediente, marca y modelo son obligatorios." });
        if (!fields["Estado del proceso"]) properties["Estado comercial"] = { status: { name: "En evaluación" } };
      }
    }
    if (req.method === "POST") {
      result = await notion("pages", {
        method: "POST",
        body: JSON.stringify({ parent: { type: "data_source_id", data_source_id: SOURCES[table] }, properties })
      });
    } else {
      const recordId = String(body.recordId || "");
      if (!/^[0-9a-f-]{32,36}$/i.test(recordId)) return json(res, 400, { error: "Identificador de registro inválido." });
      if (table === "vehicles" && !currentPage) currentPage = await notion("pages/" + recordId);
      if (table === "vehicles" && fields["Código PL definitivo"] && !fields["Estado del proceso"]) {
        const status = currentPage?.properties?.["Estado comercial"]?.status?.name;
        const allowed = ["Captación aprobada", "Aprobado para publicar", "Publicado", "En negociación", "Reservado", "Transferencia en curso", "Entregado / cerrado", "Vendido"];
        if (!allowed.includes(status)) return json(res, 400, { error: "Primero aprobá la captación; recién entonces se asigna el código comercial." });
      }
      result = await notion("pages/" + recordId, { method: "PATCH", body: JSON.stringify({ properties }) });
    }
    if (table === "vehicles" && !fields.Cliente) {
      try {
        await syncVehicleOwner(result.id, fields, currentPage || result);
        result = await notion("pages/" + result.id);
      } catch (error) {
        ownerWarning = "El vehículo se guardó, pero no se pudo vincular el titular: " + (error.message || "error de Notion.");
      }
    }
    const names = table === "vehicles" ? await relationTitleIndex() : {};
    return json(res, req.method === "POST" ? 201 : 200, { record: toRecord(result, table, names), source: "Notion", ...(ownerWarning ? { warning: ownerWarning } : {}) });
  } catch (error) {
    console.error("[PITLANE_NOTION_DATA_ERROR]", error?.stack || error);
    const status = error.status || 500;
    const message = status === 401 || status === 403
      ? "Notion rechazó la integración. Revisá que NOTION_API_KEY tenga permisos de lectura y escritura y que las bases PITLANE estén compartidas."
      : error.message || "Error interno.";
    return json(res, status === 401 || status === 403 ? 503 : status, { error: message });
  }
};

module.exports.dataTools = {
  SOURCES, MAP, notion, querySource, buildProperties, toRecord, relationTitleIndex, nextCommercialCode
};
