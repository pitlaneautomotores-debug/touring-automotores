const { validSession, json } = require("./_lib/auth");

module.exports = async function inboxData(req, res) {
  if (req.method !== "GET") return json(res, 405, { error: "Método no permitido" });
  if (!validSession(req)) return json(res, 401, { error: "La sesión del Workspace no es válida." });

  try {
    const query = new URLSearchParams();
    if (req.query?.lead_id) query.set("lead_id", String(req.query.lead_id));
    const suffix = query.toString() ? "?" + query.toString() : "";
    const upstream = await fetch("https://pitlane-bot.vercel.app/api/inbox-data" + suffix, {
      method: "GET",
      headers: {
        cookie: req.headers.cookie || "",
        accept: "application/json",
        "cache-control": "no-store"
      },
      cache: "no-store"
    });
    const body = await upstream.text();
    res.statusCode = upstream.status;
    res.setHeader("Content-Type", upstream.headers.get("content-type") || "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    return res.end(body);
  } catch (error) {
    console.error("PITLANE Inbox proxy:", error);
    return json(res, 502, { error: "No se pudo conectar con el servicio de mensajería." });
  }
};
