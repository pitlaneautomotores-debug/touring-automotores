const handlers = {
  data: require("../api/data.js"),
  dollar: require("../api/dollar.js"),
  "inbox-data": require("../api/inbox-data.js"),
  "inbox-send": require("../api/inbox-send.js"),
  jarvis: require("../api/jarvis.js"),
  login: require("../api/login.js"),
  logout: require("../api/logout.js"),
  session: require("../api/session.js"),
  valumotor: require("../api/valumotor.js"),
  "vehicle-document": require("../api/vehicle-document.js"),
  "vehicle-photo": require("../api/vehicle-photo.js"),
};

function toNodeRequest(request, url, body) {
  const headers = {};
  request.headers.forEach((value, key) => { headers[key.toLowerCase()] = value; });
  const query = {};
  for (const [key, value] of url.searchParams) query[key] = value;
  return {
    method: request.method,
    url: request.url,
    headers,
    query,
    body,
  };
}

function createNodeResponse() {
  const headers = new Headers();
  let statusCode = 200;
  let body = "";
  let ended = false;
  return {
    setHeader(name, value) { headers.set(name, String(value)); },
    getHeader(name) { return headers.get(name); },
    end(value = "") { body = value; ended = true; },
    get statusCode() { return statusCode; },
    set statusCode(value) { statusCode = Number(value) || 200; },
    toResponse() {
      return new Response(ended ? body : "", { status: statusCode, headers });
    },
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      const key = url.pathname.slice("/api/".length).replace(/\/+$/, "");
      const handler = handlers[key];
      if (!handler) {
        return Response.json({ error: "Endpoint no encontrado." }, { status: 404 });
      }

      let body;
      if (request.method !== "GET" && request.method !== "HEAD") {
        const raw = await request.arrayBuffer();
        if (raw.byteLength) {
          const contentType = request.headers.get("content-type") || "";
          if (contentType.includes("application/json")) {
            try { body = JSON.parse(new TextDecoder().decode(raw)); }
            catch { return Response.json({ error: "JSON inválido." }, { status: 400 }); }
          } else {
            body = Buffer.from(raw);
          }
        } else {
          body = {};
        }
      }

      const req = toNodeRequest(request, url, body);
      const res = createNodeResponse();
      try {
        await handler(req, res);
        return res.toResponse();
      } catch (error) {
        console.error("[PITLANE_WORKER_API_ERROR]", key, error?.stack || error);
        return Response.json({ error: "Error interno del servidor." }, { status: 500 });
      }
    }

    const assetResponse = await env.ASSETS.fetch(request);
    if (assetResponse.status !== 404 || !["GET", "HEAD"].includes(request.method)) {
      return assetResponse;
    }

    const fallback = new URL("/index.html", request.url);
    return env.ASSETS.fetch(new Request(fallback, request));
  },
};
