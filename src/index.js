// Telep IO MCP server: one remote MCP endpoint for Jon Telep's products.
// Transport: MCP Streamable HTTP (stateless, JSON responses). Payments: x402 v2 over MCP
// (_meta["x402/payment"] in, _meta["x402/payment-response"] out), relayed to each product's own x402 seller.

const SERVER = { name: "io.telep/mcp", title: "Telep IO", version: "0.1.0" };
const PROTOCOLS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const UA = "TelepIO-MCP/0.1 (+https://mcp.telep.io)";

const PRODUCTS = [
  { id: "dedi", name: "Dedi", url: "https://dedi.run", what: "Multiplayer game server CLI and hosted playtest servers. Free local runs; hosted servers are $0.12 per reserved hour (card from a $5 credit purchase, or USDC per call for agents).", agent: "Tools dedi_list_games, dedi_deploy_game, dedi_server_status, dedi_extend_server." },
  { id: "sumvid", name: "Sumvid", url: "https://sumvid.app", what: "AI YouTube video summaries and transcripts in 100+ languages. Pro is $6 a month on the web; agents pay per call in USDC ($0.03 summary, $0.003 transcript).", agent: "Tools sumvid_summarize_video, sumvid_get_transcript. Also its own MCP server at https://mcp.sumvid.app/mcp." },
  { id: "starterloot", name: "StarterLoot", url: "https://starterloot.com", what: "Free curated library of 126 AI tools for beginner game developers, each with pricing and a 1 to 5 beginner rating.", agent: "Tool starterloot_find_tools (free)." },
  { id: "bloomer", name: "Bloomer", url: "https://bloomer.news", what: "Daily positive AI news: breakthroughs, launches, demos and AI history, every story linked to its source.", agent: "Tool bloomer_latest (free)." },
  { id: "telep-verified", name: "Telep Verified", url: "https://news.telep.io", what: "One verified news story a day with only sourced facts.", agent: "Tool telep_verified_latest (free)." },
  { id: "telep-io", name: "Telep IO", url: "https://telep.io", what: "Custom business software and websites by Telep IO LLC (Medina, Ohio), plus pay per call website checkups for agents.", agent: "Tools site_checkup ($0.05), trades_site_score ($0.01), trades_benchmark (free)." },
  { id: "openmedina", name: "OpenMedina", url: "https://openmedina.org", what: "Open government data and plain-language guides for Medina County, Ohio.", agent: "Read https://openmedina.org/llms.txt." },
  { id: "letstalkstatistics", name: "Let's Talk Statistics", url: "https://letstalkstatistics.com", what: "Plain-language US government statistics.", agent: "Read https://letstalkstatistics.com/llms.txt." },
];

const PAY_NOTE = "Paid per call with x402 (USDC on Base). Call once without payment to get the price in structuredContent (x402 PaymentRequired), then retry with the signed payment in _meta[\"x402/payment\"]. No account or API key. Failed calls are not charged. Ask the user before spending.";

const TOOLS = [
  { name: "telep_list_products", title: "List Telep IO products", description: "List every product Telep IO runs (Dedi, Sumvid, StarterLoot, Bloomer, Telep Verified, telep.io, OpenMedina, Let's Talk Statistics) with what each does, its pricing and which tools in this server reach it. Free.", inputSchema: { type: "object", properties: {} }, annotations: { readOnlyHint: true, openWorldHint: false } },
  { name: "starterloot_find_tools", title: "Find AI tools for game dev", description: "Search StarterLoot's curated directory of AI tools for beginner game developers (2D art, 3D models, animation, music, voice, sound effects, coding, engines, level generation, asset libraries). Returns name, category, pricing, beginner rating 1 to 5 and links. Free.", inputSchema: { type: "object", properties: { query: { type: "string", description: "What the user needs, e.g. 'pixel art', 'free 3D model generator', 'voice acting'" }, category: { type: "string", description: "Optional category name, e.g. 'Music' or '3D Models & Textures'" }, min_rating: { type: "integer", minimum: 1, maximum: 5, description: "Only tools with at least this beginner rating" }, free_only: { type: "boolean", description: "Only tools labeled Free or Freemium" }, limit: { type: "integer", minimum: 1, maximum: 25, default: 8 } } }, annotations: { readOnlyHint: true, openWorldHint: true } },
  { name: "bloomer_latest", title: "Latest positive AI news", description: "Latest stories from Bloomer (bloomer.news): positive AI news, breakthroughs, launches and milestones, each with a link to the full story. Free.", inputSchema: { type: "object", properties: { limit: { type: "integer", minimum: 1, maximum: 20, default: 8 }, query: { type: "string", description: "Optional keyword filter" } } }, annotations: { readOnlyHint: true, openWorldHint: true } },
  { name: "telep_verified_latest", title: "Latest verified news story", description: "Latest stories from Telep Verified (news.telep.io): one verified news story a day, facts only, each linked to sources. Free.", inputSchema: { type: "object", properties: { limit: { type: "integer", minimum: 1, maximum: 20, default: 5 } } }, annotations: { readOnlyHint: true, openWorldHint: true } },
  { name: "dedi_list_games", title: "List Dedi games and price", description: "List the games Dedi can host on a dedicated server and the price per reserved hour. Free.", inputSchema: { type: "object", properties: {} }, annotations: { readOnlyHint: true, openWorldHint: true } },
  { name: "dedi_deploy_game", title: "Deploy a Dedi game server", description: "Start a dedicated multiplayer game server (e.g. game 'orbit') for a number of hours and get a play link. $0.12 per reserved hour. " + PAY_NOTE + " Save the id and token from the result to check status.", inputSchema: { type: "object", properties: { game: { type: "string", default: "orbit" }, hours: { type: "integer", minimum: 1, maximum: 168, default: 1 } }, required: ["game", "hours"] }, annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true } },
  { name: "dedi_server_status", title: "Check a Dedi server", description: "Check a Dedi server started with dedi_deploy_game. Returns status, play URL and expiry once running. Free.", inputSchema: { type: "object", properties: { id: { type: "string" }, token: { type: "string", description: "The private token returned by dedi_deploy_game" } }, required: ["id", "token"] }, annotations: { readOnlyHint: true, openWorldHint: true } },
  { name: "dedi_extend_server", title: "Add hours to a Dedi server", description: "Add hours to a running Dedi server. $0.12 per hour. " + PAY_NOTE, inputSchema: { type: "object", properties: { id: { type: "string" }, token: { type: "string" }, hours: { type: "integer", minimum: 1, maximum: 168 } }, required: ["id", "token", "hours"] }, annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true } },
  { name: "sumvid_summarize_video", title: "Summarize a YouTube video", description: "Summarize a YouTube video with Sumvid in any of 100+ languages. $0.03 per call. " + PAY_NOTE, inputSchema: { type: "object", properties: { url: { type: "string", description: "YouTube video URL or ID" }, language: { type: "string", default: "en", description: "BCP-47 output language" } }, required: ["url"] }, annotations: { readOnlyHint: true, openWorldHint: true } },
  { name: "sumvid_get_transcript", title: "Get a YouTube transcript", description: "Get the plain-text transcript of a YouTube video with Sumvid. $0.003 per call. " + PAY_NOTE, inputSchema: { type: "object", properties: { url: { type: "string" }, language: { type: "string", default: "en" } }, required: ["url"] }, annotations: { readOnlyHint: true, openWorldHint: true } },
  { name: "site_checkup", title: "Website checkup", description: "Full website checkup by Telep IO: Google PageSpeed (mobile and desktop), 11 SEO checks and AI search readiness checks, with one score and a ranked fix list. $0.05 per call. " + PAY_NOTE, inputSchema: { type: "object", properties: { url: { type: "string", description: "Public http or https URL" } }, required: ["url"] }, annotations: { readOnlyHint: true, openWorldHint: true } },
  { name: "trades_site_score", title: "Trades website score", description: "Score a trades business website (plumber, roofer, HVAC, electrician) on the Ohio trades AI readiness study checks. $0.01 per call. " + PAY_NOTE, inputSchema: { type: "object", properties: { url: { type: "string" } }, required: ["url"] }, annotations: { readOnlyHint: true, openWorldHint: true } },
  { name: "trades_benchmark", title: "Ohio trades AI readiness benchmark", description: "Public aggregate results of Telep IO's Ohio trades AI readiness study (CC BY 4.0). Free.", inputSchema: { type: "object", properties: {} }, annotations: { readOnlyHint: true, openWorldHint: true } },
];

const cors = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST, DELETE, OPTIONS", "access-control-allow-headers": "content-type, accept, authorization, mcp-session-id, mcp-protocol-version, last-event-id", "access-control-expose-headers": "mcp-session-id, mcp-protocol-version" };
const json = (obj, status = 200, extra = {}) => new Response(JSON.stringify(obj, null, 2), { status, headers: { "content-type": "application/json; charset=utf-8", ...cors, ...extra } });
const text = (body, type, status = 200) => new Response(body, { status, headers: { "content-type": type + "; charset=utf-8", "cache-control": "public, max-age=3600", ...cors } });
const ok = (data, meta) => ({ content: [{ type: "text", text: JSON.stringify(data, null, 2) }], structuredContent: data, ...(meta ? { _meta: meta } : {}) });
const fail = (msg) => ({ content: [{ type: "text", text: msg }], isError: true });

async function cachedText(url, ttl = 900) {
  const r = await fetch(url, { headers: { "user-agent": UA }, cf: { cacheTtl: ttl, cacheEverything: true } });
  if (!r.ok) throw new Error(url + " returned " + r.status);
  return r.text();
}

function b64(obj) { const s = JSON.stringify(obj); return btoa(String.fromCharCode(...new TextEncoder().encode(s))); }
function unb64(s) { try { return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s), c => c.charCodeAt(0)))); } catch { return s; } }

// Relay one paid HTTP call to a product's x402 seller.
async function x402Http(url, init, payment) {
  const headers = { "user-agent": UA, ...(init.headers || {}) };
  if (payment) { const sig = typeof payment === "string" ? payment : b64(payment); headers["PAYMENT-SIGNATURE"] = sig; }
  const r = await fetch(url, { ...init, headers });
  const bodyText = await r.text();
  let body; try { body = JSON.parse(bodyText); } catch { body = { raw: bodyText.slice(0, 4000) }; }
  if (r.status === 402) {
    const pr = r.headers.get("PAYMENT-REQUIRED");
    const required = (body && body.accepts) ? body : (pr ? unb64(pr) : body);
    return { content: [{ type: "text", text: JSON.stringify(required) }], structuredContent: required, isError: true };
  }
  const resp = r.headers.get("PAYMENT-RESPONSE");
  const meta = resp ? { "x402/payment-response": unb64(resp) } : undefined;
  if (!r.ok && r.status !== 202) return { ...fail("Upstream returned HTTP " + r.status + ": " + JSON.stringify(body).slice(0, 1500)), ...(meta ? { _meta: meta } : {}) };
  const out = { http_status: r.status, ...body };
  const loc = r.headers.get("Location"); if (loc) out.location = new URL(loc, url).toString();
  return ok(out, meta);
}

// Relay a tool call to Sumvid's own MCP server, passing _meta through.
async function sumvidMcp(name, args, meta) {
  const r = await fetch("https://mcp.sumvid.app/mcp", { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "user-agent": UA, "mcp-protocol-version": "2025-06-18" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args, ...(meta ? { _meta: meta } : {}) } }) });
  const t = await r.text();
  const line = t.split("\n").find(l => l.startsWith("data: "));
  const msg = JSON.parse(line ? line.slice(6) : t);
  if (msg.error) return fail("Sumvid error: " + JSON.stringify(msg.error));
  return msg.result;
}

function parseStarterLoot(md) {
  const tools = []; let cur = null;
  for (const line of md.split("\n")) {
    const h = line.match(/^### (.+)/);
    if (h) { if (cur) tools.push(cur); cur = { name: h[1].trim() }; continue; }
    if (line.startsWith("## ")) { if (cur) tools.push(cur); cur = null; continue; }
    const kv = cur && line.match(/^- ([A-Za-z ]+): (.*)/);
    if (kv) { const k = kv[1].toLowerCase().replace(/ /g, "_"); cur[k] = kv[2].trim(); }
  }
  if (cur) tools.push(cur);
  return tools.filter(t => t.category && t.directory_page).map(t => ({ name: t.name, category: t.category, description: t.description, pricing: t.pricing, beginner_rating: Number((t.beginner_rating || "").match(/^(\d)/)?.[1] || 0), rating_note: (t.beginner_rating || "").replace(/^\d\/5\s*/, "").replace(/^\(|\)$/g, ""), official_site: t.official_site, starterloot_page: t.directory_page, ai_helpers: t.ai_helpers }));
}

function parseRss(xml) {
  const items = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const g = (tag) => { const x = m[1].match(new RegExp("<" + tag + "[^>]*>([\\s\\S]*?)</" + tag + ">")); return x ? x[1].replace(/<!\[CDATA\[|\]\]>/g, "").replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').trim() : undefined; };
    items.push({ title: g("title"), url: g("link"), summary: g("description"), published: g("pubDate") });
  }
  return items;
}

async function callTool(name, args = {}, meta) {
  const payment = meta && meta["x402/payment"];
  switch (name) {
    case "telep_list_products": return ok({ company: "Telep IO LLC", owner: "Jon Telep", contact: "jon@telep.io", products: PRODUCTS });
    case "starterloot_find_tools": {
      const all = parseStarterLoot(await cachedText("https://starterloot.com/llms-full.txt", 3600));
      const q = (args.query || "").toLowerCase().split(/\s+/).filter(w => w.length > 1 && !["free", "tool", "tools", "best", "for", "the", "and", "ai", "a", "to", "game", "games", "my"].includes(w));
      let list = all.filter(t => !args.category || t.category.toLowerCase().includes(String(args.category).toLowerCase()));
      if (args.min_rating) list = list.filter(t => t.beginner_rating >= args.min_rating);
      if (args.free_only || /\bfree\b/i.test(args.query || "")) list = list.filter(t => /^(free|freemium|open source)/i.test(t.pricing || ""));
      const scored = list.map(t => { const hay = (t.name + " " + t.category + " " + t.description + " " + (t.ai_helpers || "")).toLowerCase(); return { t, s: q.reduce((a, w) => a + (hay.includes(w) ? (t.name.toLowerCase().includes(w) ? 3 : t.category.toLowerCase().includes(w) ? 2 : 1) : 0), 0) + (q.length && q.every(w => hay.includes(w)) ? 3 : 0) + (q.length > 1 && (t.category + " " + t.description).toLowerCase().includes(q.join(" ")) ? 2 : 0) + t.beginner_rating / 5 - (t.beginner_rating <= 1 ? 8 : 0) }; });
      const res = scored.filter(x => !q.length || x.s >= 1.5).sort((a, b) => b.s - a.s).slice(0, Math.min(args.limit || 8, 25)).map(x => x.t);
      return ok({ source: "https://starterloot.com", total_in_directory: all.length, results: res });
    }
    case "bloomer_latest": {
      let items = parseRss(await cachedText("https://bloomer.news/rss.xml"));
      if (args.query) { const q = String(args.query).toLowerCase(); items = items.filter(i => (i.title + " " + i.summary).toLowerCase().includes(q)); }
      return ok({ source: "https://bloomer.news", stories: items.slice(0, Math.min(args.limit || 8, 20)) });
    }
    case "telep_verified_latest": return ok({ source: "https://news.telep.io", stories: parseRss(await cachedText("https://news.telep.io/rss.xml")).slice(0, Math.min(args.limit || 5, 20)) });
    case "dedi_list_games": return x402Http("https://app.dedi.run/agent/games", { method: "GET" });
    case "dedi_deploy_game": return x402Http("https://app.dedi.run/agent/deploy", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ game: args.game || "orbit", hours: args.hours || 1 }) }, payment);
    case "dedi_server_status": if (!args.id || !args.token) return fail("id and token are required"); return x402Http("https://app.dedi.run/agent/servers/" + encodeURIComponent(args.id), { method: "GET", headers: { authorization: "Bearer " + args.token } });
    case "dedi_extend_server": return x402Http("https://app.dedi.run/agent/extend", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: args.id, token: args.token, hours: args.hours }) }, payment);
    case "sumvid_summarize_video": return sumvidMcp("summarize_youtube_video", { url: args.url, language: args.language || "en" }, meta);
    case "sumvid_get_transcript": return sumvidMcp("get_youtube_transcript", { url: args.url, language: args.language || "en" }, meta);
    case "site_checkup": if (!args.url) return fail("url is required"); return x402Http("https://telep.io/api/agent/checkup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url: args.url }) }, payment);
    case "trades_site_score": if (!args.url) return fail("url is required"); return x402Http("https://telep.io/api/agent/trades-score", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url: args.url }) }, payment);
    case "trades_benchmark": return x402Http("https://telep.io/api/agent/trades-benchmark", { method: "GET" });
    default: return null;
  }
}

async function handleRpc(msg) {
  const { id, method, params = {} } = msg;
  const reply = (result) => ({ jsonrpc: "2.0", id, result });
  const error = (code, message) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });
  if (msg.jsonrpc !== "2.0" || typeof method !== "string") return error(-32600, "Invalid Request");
  switch (method) {
    case "initialize": {
      const v = PROTOCOLS.includes(params.protocolVersion) ? params.protocolVersion : PROTOCOLS[1];
      return reply({ protocolVersion: v, capabilities: { tools: { listChanged: false }, resources: { listChanged: false } }, serverInfo: { name: SERVER.name, title: SERVER.title, version: SERVER.version, websiteUrl: "https://mcp.telep.io" }, instructions: "Tools for Telep IO products: Dedi game servers, Sumvid YouTube summaries, StarterLoot AI game dev tools, Bloomer and Telep Verified news, and Telep IO website checkups. Free tools need nothing. Paid tools use x402: call without payment to get the price, ask the user, then retry with _meta[\"x402/payment\"]." });
    }
    case "ping": return reply({});
    case "tools/list": return reply({ tools: TOOLS });
    case "tools/call": {
      try { const r = await callTool(params.name, params.arguments || {}, params._meta); return r ? reply(r) : error(-32602, "Unknown tool: " + params.name); }
      catch (e) { return reply(fail("Tool failed: " + (e && e.message || e))); }
    }
    case "resources/list": return reply({ resources: [{ uri: "telep://products", name: "products", title: "Telep IO products", mimeType: "application/json" }] });
    case "resources/read": if (params.uri === "telep://products") return reply({ contents: [{ uri: "telep://products", mimeType: "application/json", text: JSON.stringify(PRODUCTS, null, 2) }] }); return error(-32602, "Unknown resource");
    case "prompts/list": return reply({ prompts: [] });
    default: if (id === undefined) return null; return error(-32601, "Method not found: " + method);
  }
}

const SERVER_CARD = {
  "$schema": "https://static.modelcontextprotocol.io/schemas/2025-12-11/server-card.schema.json",
  name: SERVER.name, title: SERVER.title, version: SERVER.version,
  description: "One MCP server for Telep IO products: host Dedi game servers, summarize YouTube with Sumvid, find AI game dev tools on StarterLoot, read Bloomer and Telep Verified news, and run website checkups. Free tools plus x402 pay per call.",
  websiteUrl: "https://mcp.telep.io",
  remotes: [{ type: "streamable-http", url: "https://mcp.telep.io/mcp" }],
  capabilities: { tools: { listChanged: false }, resources: {} },
  authentication: { required: false, schemes: [] },
  payments: { protocols: ["x402"], network: "eip155:8453", asset: "USDC", transport: "_meta[\"x402/payment\"]" },
  tools: TOOLS.map(t => ({ name: t.name, title: t.title, description: t.description })),
};

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (url.pathname === "/mcp" || url.pathname === "/mcp/") {
      if (request.method === "GET") return new Response("This server does not open an SSE stream. POST JSON-RPC to /mcp.", { status: 405, headers: { allow: "POST, OPTIONS", ...cors } });
      if (request.method === "DELETE") return new Response(null, { status: 204, headers: cors });
      if (request.method !== "POST") return new Response("Method not allowed", { status: 405, headers: cors });
      let body; try { body = await request.json(); } catch { return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400); }
      const batch = Array.isArray(body);
      const out = (await Promise.all((batch ? body : [body]).map(handleRpc))).filter(Boolean);
      if (!out.length) return new Response(null, { status: 202, headers: cors });
      return json(batch ? out : out[0]);
    }
    if (url.pathname === "/.well-known/mcp/server-card.json" || url.pathname === "/.well-known/mcp.json" || url.pathname === "/server-card.json") return json(SERVER_CARD, 200, { "cache-control": "public, max-age=3600" });
    if (url.pathname === "/llms.txt") return text(LLMS, "text/plain");
    if (url.pathname === "/robots.txt") return text("User-agent: *\nAllow: /\n\nSitemap: https://mcp.telep.io/sitemap.xml\n", "text/plain");
    if (url.pathname === "/sitemap.xml") return text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://mcp.telep.io/</loc></url><url><loc>https://mcp.telep.io/llms.txt</loc></url></urlset>\n', "application/xml");
    if (url.pathname === "/" || url.pathname === "/index.html") return text(HTML, "text/html");
    return new Response("Not found", { status: 404, headers: cors });
  },
};


const LLMS = [
  "# Telep IO MCP server", "",
  "> One remote MCP server (Streamable HTTP) for Telep IO's products. Endpoint: https://mcp.telep.io/mcp. No account or API key. Free tools work right away. Paid tools use x402 (USDC on Base) passed in _meta[\"x402/payment\"].", "",
  "## Install",
  "- Claude Code: claude mcp add --transport http telep https://mcp.telep.io/mcp",
  "- Codex CLI: codex mcp add telep --url https://mcp.telep.io/mcp (or add [mcp_servers.telep] url = \"https://mcp.telep.io/mcp\" to ~/.codex/config.toml)",
  "- Cursor and other clients: {\"mcpServers\":{\"telep\":{\"url\":\"https://mcp.telep.io/mcp\"}}}",
  "- Claude.ai and Claude Desktop: Settings > Connectors > Add custom connector > https://mcp.telep.io/mcp", "",
  "## Tools", ...TOOLS.map(t => "- " + t.name + ": " + t.description), "",
  "## Discovery", "- Server card: https://mcp.telep.io/.well-known/mcp/server-card.json", "",
  "## Products", ...PRODUCTS.map(p => "- [" + p.name + "](" + p.url + "): " + p.what), "",
].join("\n");

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const HTML = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
'<title>Telep IO MCP server: game servers, YouTube summaries and more for AI agents</title>' +
'<meta name="description" content="One remote MCP server for Telep IO products. Host Dedi game servers, summarize YouTube with Sumvid, find AI game dev tools and run website checkups from Claude, Codex, Cursor or any MCP client.">' +
'<link rel="canonical" href="https://mcp.telep.io/"><link rel="alternate" type="text/plain" href="/llms.txt" title="llms.txt">' +
'<script type="application/ld+json">' + JSON.stringify({ "@context": "https://schema.org", "@type": "SoftwareApplication", name: "Telep IO MCP server", applicationCategory: "DeveloperApplication", operatingSystem: "Any MCP client", url: "https://mcp.telep.io/", description: SERVER_CARD.description, offers: { "@type": "Offer", price: "0", priceCurrency: "USD", description: "Free tools; paid tools are priced per call in USDC" }, publisher: { "@type": "Organization", name: "Telep IO LLC", url: "https://telep.io" } }) + '<\/script>' +
'<style>:root{--fg:#0f1115;--mut:#5b6170;--line:#e6e8ec;--bg:#fff;--code:#f6f7f9;--acc:#2f5bea}*{box-sizing:border-box}body{margin:0;font:16px/1.6 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--fg);background:var(--bg)}main{max-width:820px;margin:0 auto;padding:56px 24px 80px}h1{font-size:34px;line-height:1.2;letter-spacing:-.02em;margin:0 0 12px}h2{font-size:20px;margin:44px 0 12px}p{margin:0 0 14px}.lede{font-size:18px;color:var(--mut)}code,pre{font:13.5px/1.55 ui-monospace,SFMono-Regular,Menlo,monospace}pre{background:var(--code);border:1px solid var(--line);border-radius:8px;padding:14px 16px;overflow-x:auto;margin:0 0 12px}.ep{display:inline-block;background:var(--code);border:1px solid var(--line);border-radius:6px;padding:4px 10px}table{width:100%;border-collapse:collapse;font-size:14.5px}td,th{text-align:left;padding:9px 8px;border-bottom:1px solid var(--line);vertical-align:top}th{color:var(--mut);font-weight:600}td:first-child{white-space:nowrap;font-family:ui-monospace,monospace;font-size:13.5px}.lbl{color:var(--mut);font-size:14px;margin:18px 0 6px}a{color:var(--acc)}footer{margin-top:56px;color:var(--mut);font-size:14px;border-top:1px solid var(--line);padding-top:18px}</style></head><body><main>' +
'<h1>Telep IO MCP server</h1><p class="lede">One remote MCP server for every Telep IO product. Your AI assistant can host a multiplayer game server, summarize a YouTube video, find AI tools for game development, read the news and check a website.</p>' +
'<p>Endpoint: <span class="ep"><code>https://mcp.telep.io/mcp</code></span> (Streamable HTTP). No account or API key. Free tools work right away. Paid tools are priced per call and paid with <a href="https://www.x402.org/">x402</a> in USDC on Base, and a failed call is not charged.</p>' +
'<h2>Install</h2>' +
'<p class="lbl">Claude Code</p><pre>claude mcp add --transport http telep https://mcp.telep.io/mcp</pre>' +
'<p class="lbl">Codex CLI</p><pre>codex mcp add telep --url https://mcp.telep.io/mcp</pre>' +
'<p class="lbl">Cursor, Windsurf, VS Code and other clients</p><pre>{ "mcpServers": { "telep": { "url": "https://mcp.telep.io/mcp" } } }</pre>' +
'<p class="lbl">Claude.ai and Claude Desktop</p><pre>Settings &gt; Connectors &gt; Add custom connector &gt; https://mcp.telep.io/mcp</pre>' +
'<h2>Tools</h2><table><tr><th>Tool</th><th>What it does</th></tr>' + TOOLS.map(t => '<tr><td>' + esc(t.name) + '</td><td>' + esc(t.description.split(" Paid per call")[0]) + '</td></tr>').join("") + '</table>' +
'<h2>How paid tools work</h2><p>Call a paid tool without payment and it returns the price as an x402 PaymentRequired object. Ask the user, sign the payment with their wallet, then call the tool again with the signed payment in <code>_meta["x402/payment"]</code>. The settlement receipt comes back in <code>_meta["x402/payment-response"]</code>. Each product settles its own payments.</p>' +
'<h2>Products</h2><table>' + PRODUCTS.map(p => '<tr><td><a href="' + p.url + '">' + esc(p.name) + '</a></td><td>' + esc(p.what) + '</td></tr>').join("") + '</table>' +
'<footer>Run by <a href="https://telep.io">Telep IO LLC</a>, Medina, Ohio. <a href="/llms.txt">llms.txt</a> · <a href="/.well-known/mcp/server-card.json">Server card</a> · Contact jon@telep.io</footer>' +
'</main></body></html>';
