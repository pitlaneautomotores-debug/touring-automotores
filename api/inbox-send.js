const { validSession, json } = require("./_lib/auth");

module.exports = async function inboxSend(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "Método no permitido" });
  if (!validSession(req)) return json(res, 401, { error: "La sesión del Workspace no es válida." });

  try {
    let body = req.body || {};
    if (typeof body === "string") {
      try { body = JSON.parse(body); }
      catch { return json(res, 400, { error: "Solicitud inválida." }); }
    }
    const upstream = await fetch("https://pitlane-bot.vercel.app/api/inbox-send", {
      method: "POST",
      headers: {
        cookie: req.headers.cookie || "",
        "content-type": "application/json",
        accept: "application/json"
      },
      body: JSON.stringify(body),
      cache: "no-store"
    });
    const responseBody = await upstream.text();
    res.statusCode = upstream.status;
    res.setHeader("Content-Type", upstream.headers.get("content-type") || "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    return res.end(responseBody);
  } catch (error) {
    console.error("PITLANE Inbox send proxy:", error);
    return json(res, 502, { error: "No se pudo conectar con el servicio de mensajería." });
  }
};
