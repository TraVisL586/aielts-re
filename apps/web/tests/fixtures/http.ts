/** Phản hồi JSON giả cho test service: services/http.ts chỉ parse body khi content-type là JSON. */
export function jsonResponse(body: BodyInit | null, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  if (!headers.has("content-type")) headers.set("content-type", "application/json");
  return new Response(body, { ...init, headers });
}
