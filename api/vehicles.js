const { validSession, json } = require("./_lib/auth");

const BASE = process.env.AIRTABLE_BASE_ID || "appROdNHdlsQ1b7Sh";
const TABLE = "tblKZwc34RJUuwaDu";

async function airtable(path, options = {}) {
  const configuredToken = process.env.AIRTABLE_PAT;
  if (!configuredToken) throw new Error("Falta configurar AIRTABLE_PAT en el servidor.");
  // Accept either the raw Airtable PAT or a value pasted with a Bearer prefix/quotes.
  const token = configuredToken.trim().replace(/^["']|["']$/g, "").replace(/^Bearer\s+/i, "").trim();
  if (!token) throw new Error("AIRTABLE_PAT está vacío después de normalizar el formato.");

  const response = await fetch("https://api.airtable.com/v0/" + BASE + "/" + TABLE + path, {
    ...options,
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });

  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.error?.message || "Error de conexión con Airtable.");
    error.status = response.status;
    error.airtableType = data.error?.type || "unknown";
    throw error;
  }
  return data;
}

module.exports = async function (req, res) {
  if (!validSession(req)) return json(res, 401, { error: "Sesión vencida. Volvé a ingresar." });

  try {
    if (req.method === "GET") {
      const data = await airtable("?pageSize=100");
      return json(res, 200, { records: data.records || [] });
    }

    if (req.method === "POST") {
      const body = typeof req.body === "object" && req.body ? req.body : {};
      const fields = {
        "Estado del proceso": "En evaluación",
        "Expediente": String(body.expediente || "").trim()
      };

      const map = {
        brand: "Marca",
        model: "Modelo",
        version: "Versión",
        year: "Año",
        km: "Kilometraje",
        color: "Color"
      };

      for (const [key, label] of Object.entries(map)) {
        const value = body[key];
        if (value !== undefined && value !== null && value !== "") {
          fields[label] = ["year", "km"].includes(key) ? Number(value) : String(value).trim();
        }
      }

      if (!fields["Expediente"]) return json(res, 400, { error: "El código de expediente es obligatorio." });
      if (!fields["Marca"] || !fields["Modelo"]) return json(res, 400, { error: "Marca y modelo son obligatorios." });
      if (fields["Año"] !== undefined && (!Number.isInteger(fields["Año"]) || fields["Año"] < 1900 || fields["Año"] > new Date().getFullYear() + 1)) {
        return json(res, 400, { error: "Año inválido." });
      }
      if (fields["Kilometraje"] !== undefined && (!Number.isFinite(fields["Kilometraje"]) || fields["Kilometraje"] < 0)) {
        return json(res, 400, { error: "Kilometraje inválido." });
      }

      const created = await airtable("", {
        method: "POST",
        body: JSON.stringify({ records: [{ fields }] })
      });
      return json(res, 201, { record: created.records?.[0] || null });
    }

    return json(res, 405, { error: "Método no permitido" });
  } catch (error) {
    const configuredToken = String(process.env.AIRTABLE_PAT || "").trim()
      .replace(/^["']|["']$/g, "").replace(/^Bearer\\s+/i, "").trim();
    const diagnostic = {
      tokenConfigured: Boolean(configuredToken),
      tokenHasPatPrefix: configuredToken.startsWith("pat"),
      tokenHasSeparator: configuredToken.includes("."),
      tokenLength: configuredToken.length,
      authorizationHeaderBuilt: Boolean(configuredToken),
      targetBase: BASE,
      targetTable: TABLE
    };
    const safeDiagnostic = "Diagnóstico seguro: AIRTABLE_PAT=" + (diagnostic.tokenConfigured ? "presente" : "ausente")
      + "; prefijo PAT=" + (diagnostic.tokenHasPatPrefix ? "sí" : "no")
      + "; separador=" + (diagnostic.tokenHasSeparator ? "sí" : "no")
      + "; longitud=" + diagnostic.tokenLength
      + "; base=" + diagnostic.targetBase + "; tabla=" + diagnostic.targetTable + ".";
    if (error.status === 401 || error.status === 403) {
      return json(res, 503, {
        error: "Airtable respondió HTTP " + error.status + " (" + (error.airtableType || "tipo no informado") + "): " + error.message + ". La solicitud no se guardó. " + safeDiagnostic
      });
    }
    return json(res, 500, { error: (error.message || "Error interno") + " " + safeDiagnostic });
  }
};
