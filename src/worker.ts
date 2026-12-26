import astroWorker from "@astrojs/cloudflare/entrypoints/server";
import { canonicalRedirectPath, isAlternateProductionHostname } from "@/lib/redirects";

export default {
  async fetch(request: Request, env: Cloudflare.Env, context: ExecutionContext) {
    if (request.method === "GET" || request.method === "HEAD") {
      const url = new URL(request.url);
      const alternateHostname = isAlternateProductionHostname(url.hostname);
      const redirectPath = canonicalRedirectPath(url.pathname);

      if (alternateHostname) {
        url.hostname = "www.impactpockets.com";
      }

      if (redirectPath) {
        url.pathname = redirectPath;
      }

      if (alternateHostname || redirectPath) {
        return Response.redirect(url, 308);
      }
    }

    const response = await astroWorker.fetch(request, env, context);
    const hostname = new URL(request.url).hostname;
    const identifiedResponse = new Response(response.body, response);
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
