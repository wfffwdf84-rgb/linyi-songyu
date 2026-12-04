import { NextResponse } from "next/server";
import { getAdminSession, requireRole, type AdminSession } from "@/lib/admin-auth";

/**
 * A 401 for a request that carries no admin session.
 *
 * The status code stays 401 - the admin panel's JavaScript branches on it - but
 * the response also says noindex: robots.txt already disallows /api/, yet a URL
 * discovered through a link can still be fetched, and a bare 401 is exactly what
 * Search Console reports as "blocked due to other 4xx".
 */
export function unauthorizedResponse(): NextResponse {
  return NextResponse.json(
    { ok: false, error: "unauthorized" },
    { status: 401, headers: { "X-Robots-Tag": "noindex, nofollow" } },
  );
}

/**
 * Sales may read enquiries, never the catalogue editor. The navigation hiding
 * the section is convenience; this guard is the access control, and every
 * product write route calls it before reading the request body.
 */
export type EditorGuard =
  | { session: AdminSession; response: null }
  | { session: null; response: NextResponse };

export async function editorOnly(): Promise<EditorGuard> {
  const session = await getAdminSession();
  if (!session) {
    return { session: null, response: unauthorizedResponse() };
  }
  if (!requireRole(session, ["owner", "editor"])) {
    return {
      session: null,
      response: NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 }),
    };
  }
  return { session, response: null };
}
