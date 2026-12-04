/**
 * The answer for a GET on a route handler that only accepts writes.
 *
 * Next.js replies 405 to a method a route handler does not export. A crawler
 * that asks such an endpoint for a GET is not doing anything useful: nothing is
 * served at that URL by GET, so 404 states it better and Search Console drops a
 * 404 quietly instead of reporting "blocked due to other 4xx". The real write
 * methods keep their own status codes.
 */
export function methodNotFound(): Response {
  return new Response("not_found", {
    status: 404,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
