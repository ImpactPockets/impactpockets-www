# Impact Pockets public pages

Send a GET request to `https://www.impactpockets.com/api/pages` for the titles and addresses of the firm's five public pages. Each address accepts `Accept: text/markdown` as well as HTML. No sign-in is required.

The MCP server at `https://www.impactpockets.com/mcp` offers the same directory through the read-only tool `list_public_pages`. Pass `{}` as its input. Check service availability with `GET /api/health`.
