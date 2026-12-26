import card from "../../public/.well-known/mcp/server-card.json";
import pages from "./public-pages.json";

const origin = "https://www.impactpockets.com";
const stagingOrigin = "https://impactpockets-www-staging.biglane.workers.dev";
function pageDirectory(request: Request) {
  const base = new URL(request.url).origin === stagingOrigin ? stagingOrigin : origin;
  return pages.map(({path, title}) => ({title, url: base + path}));
}
const serverInfo = card.serverInfo;
const supportedVersions = [card.protocolVersion, "2025-06-18", "2025-03-26"];
const listTool = card.tools[0];
const json = (data: unknown, status = 200) => Response.json(data, {status});
const error = (id: unknown, code: number, message: string, status = 200) =>
  json({jsonrpc: "2.0", id: id ?? null, error: {code, message}}, status);

async function handleMcp(request: Request) {
  if (request.method !== "POST") return new Response(null, {status: 405, headers: {Allow: "POST"}});
  const caller = request.headers.get("Origin");
  if (caller && caller !== new URL(request.url).origin) return new Response(null, {status: 403});
  if (request.headers.get("Content-Type")?.split(";")[0].trim() !== "application/json") return new Response(null, {status: 415});
  if (Number(request.headers.get("Content-Length")) > 16384) return new Response(null, {status: 413});
  const reader = request.body?.getReader();
  if (!reader) return error(null, -32700, "Missing JSON", 400);
  const decoder = new TextDecoder();
  let body = "", size = 0;
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.byteLength;
    if (size > 16384) { await reader.cancel(); return new Response(null, {status: 413}); }
    body += decoder.decode(chunk.value, {stream: true});
  }
  let message;
  try { message = JSON.parse(body + decoder.decode()); }
  catch { return error(null, -32700, "Invalid JSON", 400); }
  if (!message || message.jsonrpc !== "2.0" || typeof message.method !== "string") return error(null, -32600, "Invalid request", 400);
  const {id, method, params} = message;
  if (id === undefined) return new Response(null, {status: 202});
  if (typeof id !== "string" && !Number.isSafeInteger(id)) return error(null, -32600, "Invalid request id", 400);
  const ok = (result: unknown) => json({jsonrpc: "2.0", id, result});
  switch (method) {
    case "initialize": return ok({protocolVersion: supportedVersions.includes(params?.protocolVersion) ? params.protocolVersion : supportedVersions[0], serverInfo, capabilities: {tools: {}}});
    case "ping": return ok({});
    case "tools/list": return ok({tools: [listTool]});
    case "tools/call": {
      const args = params?.arguments === undefined ? {} : params.arguments;
      if (params?.name !== listTool.name || !args || typeof args !== "object" || Array.isArray(args)
          || Object.keys(args).some(key => key !== "query")
          || (args.query !== undefined && (typeof args.query !== "string" || args.query.length > 120))) {
        return error(id, -32602, "Expected an optional page title query of up to 120 characters");
      }
      const search = (args.query || "").trim().toLowerCase();
      const matches = pageDirectory(request).filter(page => page.title.toLowerCase().includes(search));
      return ok({content: [{type: "text", text: JSON.stringify(matches)}]});
    }
    default: return error(id, -32601, "Method not found");
  }
}

export function discoveryResponse(request: Request, path: string): Promise<Response> | Response | undefined {
  if (path === "/mcp") return handleMcp(request);
  if (!["/api/pages", "/api/health", "/.well-known/mcp/server-card.json"].includes(path)) return;
  if (!["GET", "HEAD"].includes(request.method)) return new Response(null, {status:405, headers:{Allow:"GET, HEAD"}});
  const data = path === "/api/pages" ? pageDirectory(request) : path === "/api/health" ? {status:"ok"} : card;
  return new Response(request.method === "HEAD" ? null : JSON.stringify(data), {headers: {"Content-Type":"application/json; charset=utf-8","Access-Control-Allow-Origin":"*"}});
}
