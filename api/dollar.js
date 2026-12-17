const { validSession, json } = require("./_lib/auth");

module.exports = async function(req, res) {
  if (!validSession(req)) return json(res, 401, { error: "Sesión vencida. Volvé a ingresar." });
  if (req.method !== "GET") return json(res, 405, { error: "Método no permitido." });
  try {
    const response = await fetch("https://dolarapi.com/v1/dolares", { headers: { Accept: "application/json" } });
    if (!response.ok) return json(res, 502, { error: "La fuente de cotización no respondió." });
    const rows = await response.json();
    const quotes = ["oficial", "blue"].map(name => {
      const item = rows.find(row => String(row.casa || "").toLowerCase() === name);
      return item ? { name: name === "oficial" ? "Oficial" : "Blue", buy: item.compra, sell: item.venta, updatedAt: item.fechaActualizacion || null } : null;
    }).filter(Boolean);
    if (!quotes.length) return json(res, 502, { error: "La fuente no devolvió cotizaciones oficiales ni blue." });
    return json(res, 200, { quotes, source: "DolarAPI", fetchedAt: new Date().toISOString() });
  } catch (error) {
    console.error("[PITLANE_DOLLAR_ERROR]", error && (error.stack || error.message || String(error)));
    return json(res, 502, { error: "No se pudo consultar la cotización del dólar." });
  }
};
