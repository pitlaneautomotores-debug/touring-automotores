const { createClient } = require("@supabase/supabase-js");
const { validSession, json } = require("./_lib/auth");

const TABLES = ["conversations", "contacts", "opportunities", "leads", "vehicles", "consignment_cases"];

module.exports = async function handler(req, res) {
  if (req.method !== "GET") return json(res, 405, { error: "Método no permitido" });
  if (!validSession(req)) return json(res, 401, { error: "Sesión inválida o vencida." });

  const url = new URL(req.url, "http://localhost");
  const conversationId = url.searchParams.get("conversationId");
  if (conversationId && !/^[0-9a-f-]{36}$/i.test(conversationId)) {
    return json(res, 400, { error: "conversationId inválido." });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    return json(res, 503, { error: "Falta configurar SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en el servidor." });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  try {
    const results = await Promise.all(TABLES.map(async (table) => {
      let query = supabase.from(table).select("*");
      if (table === "conversations") {
        query = query.order("last_message_at", { ascending: false, nullsFirst: false }).limit(200);
      } else {
        query = query.order("updated_at", { ascending: false }).limit(500);
      }
      const result = await query;
      if (result.error) throw new Error("No se pudo consultar " + table + ": " + result.error.message);
      return [table, result.data || []];
    }));

    const payload = Object.fromEntries(results);
    payload.messages = [];
    if (conversationId) {
      const result = await supabase
        .from("messages")
        .select("*")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: true })
        .limit(500);
      if (result.error) throw new Error("No se pudieron consultar los mensajes: " + result.error.message);
      payload.messages = result.data || [];
    }

    return json(res, 200, { ...payload, isOutboundEnabled: false });
  } catch (error) {
    console.error("[api/inbox]", error);
    return json(res, 500, { error: "No se pudieron cargar los datos del Inbox." });
  }
};
