import { describe, expect, it } from "vitest";
import { discoveryResponse } from "../src/lib/discovery";

const base = "https://www.impactpockets.com";
async function rpc(method: string, params = {}) {
  const request = new Request(base + "/mcp", {method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify({jsonrpc:"2.0", id:1, method, params})});
  return (await discoveryResponse(request, "/mcp"))!.json() as Promise<any>;
}

describe("public page discovery", () => {
  it("advertises and serves the same read-only directory in MCP and HTTP", async () => {
    const init = await rpc("initialize", {protocolVersion:"2025-06-18"});
    expect(init.result.protocolVersion).toBe("2025-06-18");
    const list = await rpc("tools/list");
    const tool = list.result.tools[0];
    expect(tool.annotations.readOnlyHint).toBe(true);
    const call = await rpc("tools/call", {name:tool.name, arguments:{}});
    const rest = await discoveryResponse(new Request(base + "/api/pages"), "/api/pages");
    const pages = await rest!.json();
    expect(pages).toHaveLength(5);
    expect(JSON.parse(call.result.content[0].text)).toEqual(pages);
  });
  it("rejects unknown tools and arguments", async () => {
    expect((await rpc("tools/call", {name:"unknown"})).error.code).toBe(-32602);
    expect((await rpc("tools/call", {name:"list_public_pages", arguments:{url:base}})).error.code).toBe(-32602);
  });
});
