import pages from "./lib/public-pages.json";
import { discoveryResponse } from "./lib/discovery";
import astroWorker from "@astrojs/cloudflare/entrypoints/server";
import { canonicalRedirectPath, isAlternateProductionHostname } from "@/lib/redirects";

function prefersMarkdown(accept: string) {
  const weights = new Map<string, number>();
  for (const entry of accept.toLowerCase().split(",")) {
    const [type, ...parameters] = entry.trim().split(";").map(value => value.trim());
    const quality = parameters.find(parameter => parameter.startsWith("q="));
    const weight = quality === undefined ? 1 : Number(quality.slice(2));
    if (Number.isFinite(weight) && weight >= 0 && weight <= 1) weights.set(type, weight);
  }
  const markdown = weights.get("text/markdown") || 0;
  const html = weights.get("text/html") ?? weights.get("text/*") ?? weights.get("*/*") ?? 0;
  return markdown > 0 && markdown >= html;
}

export default {
  async fetch(request: Request, env: Cloudflare.Env, context: ExecutionContext) {
    const url = new URL(request.url);
    if (isAlternateProductionHostname(url.hostname) && ["GET", "HEAD"].includes(request.method)) {
      url.hostname = "www.impactpockets.com";
      return Response.redirect(url, 308);
    }
    const endpoint = discoveryResponse(request, url.pathname);
    const staticDiscovery = url.pathname.startsWith("/.well-known/") || ["/openapi.json", "/agent-api.md"].includes(url.pathname);
    if (!endpoint && !staticDiscovery && ["GET", "HEAD"].includes(request.method)) {
      const redirectPath = canonicalRedirectPath(url.pathname);
      if (redirectPath) { url.pathname = redirectPath; return Response.redirect(url, 308); }
    }
    const document = pages.some(page => page.path === url.pathname) && ["GET", "HEAD"].includes(request.method);
    const markdown = document && prefersMarkdown(request.headers.get("Accept") || "");
    const assetUrl = new URL(url.pathname === "/" ? "/home.md" : url.pathname + "page.md", url);
    const response = endpoint ? await endpoint : markdown ? await env.ASSETS.fetch(new Request(assetUrl, request))
      : staticDiscovery ? await env.ASSETS.fetch(request) : await astroWorker.fetch(request, env, context);
    const hostname = new URL(request.url).hostname;
    const identifiedResponse = new Response(response.body, response);
    if (document && !identifiedResponse.headers.get("Vary")?.split(",").some(value => value.trim().toLowerCase() === "accept")) {
      identifiedResponse.headers.append("Vary", "Accept");
    }
    if (document && !identifiedResponse.headers.get("Link")?.includes('rel="api-catalog"')) {
      identifiedResponse.headers.append("Link", '</.well-known/api-catalog>; rel="api-catalog"; type="application/linkset+json"');
    }
    if (markdown && response.ok) identifiedResponse.headers.set("Content-Type", "text/markdown; charset=utf-8");
    if (staticDiscovery && response.ok) {
      if (url.pathname === "/.well-known/api-catalog") identifiedResponse.headers.set("Content-Type", "application/linkset+json");
      if (url.pathname.endsWith(".md")) identifiedResponse.headers.set("Content-Type", "text/markdown; charset=utf-8");
      identifiedResponse.headers.set("Access-Control-Allow-Origin", "*");
    }
    identifiedResponse.headers.set("X-Release-Candidate", import.meta.env.PUBLIC_RELEASE_CANDIDATE || "local-uncommitted");
    if (hostname === "www.impactpockets.com" || hostname === "impactpockets.com") return identifiedResponse;
    identifiedResponse.headers.set("X-Robots-Tag", "noindex, nofollow");
    identifiedResponse.headers.set("Cache-Control", "no-store");
    if (!identifiedResponse.headers.get("Content-Type")?.includes("text/html")) return identifiedResponse;
    identifiedResponse.headers.delete("Content-Length");
    return new HTMLRewriter()
      .on('meta[name="robots"]', { element(element) { element.remove(); } })
      .on('head', { element(element) { element.append('<meta name="robots" content="noindex, nofollow">', { html: true }); } })
      .transform(identifiedResponse);
  }
};
