const { validSession, json } = require("./_lib/auth");

const API = "https://api.valumotor.com/api/v1";

module.exports = async function(req, res) {
  if (!validSession(req)) return json(res, 401, { error: "Sesión vencida. Volvé a ingresar." });
  if (req.method !== "GET") return json(res, 405, { error: "Método no permitido." });

  const key = String(process.env.VALUMOTOR_API_KEY || "").trim();
  if (!key) return json(res, 503, { error: "Falta configurar VALUMOTOR_API_KEY en el entorno Preview de PITLANE." });

  const action = String(req.query?.action || "");
  const q = String(req.query?.q || "").trim();
  let path = "";

  if (action === "search") {
    if (q.length < 2 || q.length > 100) return json(res, 400, { error: "La búsqueda debe tener entre 2 y 100 caracteres." });
    path = "/buscar?q=" + encodeURIComponent(q);
  } else if (action === "brands") {
    path = "/autos/marcas";
  } else if (action === "prices") {
    const brand = String(req.query?.brand || "").trim();
    if (!brand || brand.length > 80) return json(res, 400, { error: "Indicá una marca válida." });
    path = "/autos/precios?marca=" + encodeURIComponent(brand);
  } else if (action === "version") {
    const id = String(req.query?.id || "").trim();
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) return json(res, 400, { error: "Identificador de versión inválido." });
    path = "/versiones/" + encodeURIComponent(id);
  } else {
    return json(res, 400, { error: "Consulta Valumotor no válida." });
  }

  try {
    const response = await fetch(API + path, {
      method: "GET",
      headers: { Authorization: "Bearer " + key, Accept: "application/json" }
    });
    const text = await response.text();
    let data;
    try { data = text ? JSON.parse(text) : {}; }
    catch { data = { message: text.slice(0, 1000) }; }

    if (!response.ok) {
      const message = response.status === 401 ? "Valumotor rechazó la API key. Revisá que esté activa." :
        response.status === 429 ? "Se alcanzó el límite de consultas de Valumotor. Esperá antes de volver a intentar." :
        (data.error || data.message || "Valumotor no pudo completar la consulta.");
      return json(res, response.status === 429 ? 429 : 502, { error: message, providerStatus: response.status });
    }
    return json(res, 200, { data, provider: "Valumotor", queriedAt: new Date().toISOString() });
  } catch (error) {
    console.error("[PITLANE_VALUMOTOR_ERROR]", error && (error.stack || error.message || String(error)));
    return json(res, 502, { error: "No se pudo conectar con Valumotor. Intentá nuevamente." });
  }
};
