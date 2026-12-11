export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "Método no permitido" });

  let body = req.body || {};
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { body = {}; }
  }

  const nombre = String(body.nombre || "").trim().slice(0, 100);
  const tel = String(body.tel || "").trim().slice(0, 40);
  const interes = String(body.interes || "").trim().slice(0, 300);
  const detalle = String(body.detalle || "").trim().slice(0, 1000);
  const digits = tel.replace(/\\D/g, "");

  if (!nombre || digits.length < 8) {
    return res.status(400).json({ ok: false, error: "Revisá nombre y WhatsApp" });
  }

  const url = process.env.SHEETS_WEBHOOK_URL;
  if (!url) {
    console.error("Falta SHEETS_WEBHOOK_URL");
    return res.status(500).json({ ok: false, error: "Servidor sin configurar" });
  }

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tipo: "formulario web",
        nombre,
        tel,
        canal: "Web",
        interes: [interes, detalle].filter(Boolean).join(" — "),
        estado: "nuevo",
        fecha: new Date().toISOString()
      })
    });
    if (!response.ok) return res.status(502).json({ ok: false, error: "No se pudo registrar la consulta" });
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error(error);
    return res.status(502).json({ ok: false, error: "Error al enviar la consulta" });
  }
}
