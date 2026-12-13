// Public origin of this Throughline server (for absolute links and the MCP URL shown in Account settings).
// Kept free of MCP SDK imports so UI routes can use it without pulling the SDK into the dep scan.
export function publicOrigin(request: Request) {
  if (process.env.THROUGHLINE_PUBLIC_URL) return process.env.THROUGHLINE_PUBLIC_URL.replace(/\/$/, "");
  const url = new URL(request.url);
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0].trim() || url.protocol.replace(":", "");
  const host = request.headers.get("x-forwarded-host")?.split(",")[0].trim() || url.host;
  return `${proto}://${host}`;
}
