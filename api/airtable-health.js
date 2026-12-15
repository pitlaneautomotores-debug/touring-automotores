const { json } = require("./_lib/auth");

module.exports = async function(req, res) {
  if (req.method !== "GET") return json(res, 405, { ok: false });
  const token = process.env.AIRTABLE_PAT;
  const base = process.env.AIRTABLE_BASE_ID || "appROdNHdlsQ1b7Sh";
  if (!token) return json(res, 200, { ok: false, stage: "configuration", message: "AIRTABLE_PAT ausente" });
  try {
    const response = await fetch("https://api.airtable.com/v0/" + base + "/tblKZwc34RJUuwaDu?maxRecords=1", {
      headers: { Authorization: "Bearer " + token }
    });
    let data = {};
    try { data = await response.json(); } catch {}
    if (response.ok) return json(res, 200, { ok: true, stage: "airtable", status: response.status });
    const err = data.error || {};
    return json(res, 200, {
      ok: false,
      stage: "airtable",
      status: response.status,
      type: typeof err === "object" ? (err.type || err.name || "API_ERROR") : "API_ERROR",
      message: typeof err === "object" ? (err.message || "Airtable rechazó la solicitud") : String(err)
    });
  } catch (e) {
    return json(res, 200, { ok: false, stage: "network", message: "No se pudo contactar Airtable" });
  }
};
