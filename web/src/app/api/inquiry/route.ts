import { NextResponse, after } from "next/server";
import { methodNotFound } from "@/lib/api-response";
import {
  inquiryStorageConfigured,
  inquiryStorageUnavailable,
  rewriteInquiry,
  saveInquiry,
} from "@/lib/inquiry-store";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { INQUIRY_EMAIL_PATTERN, INQUIRY_EMAIL_MAX } from "@/lib/inquiry";
import { toChinese } from "@/lib/translate";
import { readVisitorGeo } from "@/lib/visitor-geo";

function text(value: unknown, limit = 120) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, limit);
}

/** The inquiry form only ever posts; a GET has nothing to read, so it 404s. */
export function GET() {
  return methodNotFound();
}

export async function POST(request: Request) {
  const limited = rateLimit(`inquiry:${clientIp(request)}`, 6, 10 * 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json(
      { ok: false, error: "rate" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "body" }, { status: 400 });
  }

  // Honeypot: a real visitor never fills this hidden field.
  if (text(body.website)) return NextResponse.json({ ok: true, reference: "" });

  const company = text(body.company, 160);
  const contact = text(body.contact);
  // Cap at 500 so the control-character strip still runs, then judge the real
  // length below: a 130-character address must fail, not be silently shortened.
  const email = text(body.email, 500);
  const message = text(body.message, 2000);
  // Which form sent this. Anything unknown - including an older client that
  // sends no form at all - is treated as the full inquiry form, so nothing that
  // used to work suddenly gets rejected.
  const form = body.form === "messagebox" ? "messagebox" : "quote";
  const types = Array.isArray(body.types)
    ? body.types.map((value) => text(value, 40)).filter(Boolean).slice(0, 8)
    : [];

  // The message box asks for a company name as a required field; the full
  // inquiry form keeps it optional. Contact details are required either way.
  if (form === "messagebox" && !company) {
    return NextResponse.json({ ok: false, error: "company_required" }, { status: 400 });
  }
  if (!contact) {
    return NextResponse.json({ ok: false, error: "contact_required" }, { status: 400 });
  }
  // Email is optional, but a typo in a reply address loses the lead: reject it
  // instead of storing something nobody can answer.
  if (email && (email.length > INQUIRY_EMAIL_MAX || !INQUIRY_EMAIL_PATTERN.test(email))) {
    return NextResponse.json({ ok: false, error: "invalid_email" }, { status: 400 });
  }
  // The contact form sends inquiry types; the message box sends a message.
  // Either one is enough.
  if (types.length === 0 && !message) {
    return NextResponse.json({ ok: false, error: "invalid" }, { status: 400 });
  }

  const items = Array.isArray(body.items)
    ? body.items
        .slice(0, 20)
        .map((raw) => {
          const item = (raw ?? {}) as Record<string, unknown>;
          const qty = Number(item.qty);
          return {
            partNumber: text(item.partNumber, 60),
            qty: Number.isFinite(qty) ? Math.max(1, Math.min(9999, Math.round(qty))) : 1,
          };
        })
        .filter((item) => item.partNumber)
    : [];

  if (!inquiryStorageConfigured()) {
    // Missing credentials mean the same thing to the visitor as an outage: the
    // lead cannot be stored, so the form offers the WhatsApp hand-off.
    return NextResponse.json({ ok: false, error: "storage_unavailable" }, { status: 503 });
  }

  try {
    const geo = readVisitorGeo(request.headers);
    const { id, receivedAt, record } = await saveInquiry({
      locale: text(body.locale, 8),
      page: text(body.page, 200),
      form,
      types,
      urgent: body.urgent === true,
      company,
      contact,
      // Omit the key entirely when empty so old readers see the same shape.
      ...(email ? { email } : {}),
      vin: text(body.vin, 60),
      brand: text(body.brand, 60),
      message,
      notes: text(body.notes, 2000),
      photoName: text(body.photoName, 200),
      ipCountry: geo.country,
      ipCity: geo.city,
      ipTimezone: geo.timezone,
      items,
    });

    // Render the lead in Chinese after responding, so the WhatsApp hand-off is
    // never delayed by a translation call. A failure just leaves the original.
    after(async () => {
      try {
        const [messageZh, notesZh] = await Promise.all([
          record.message ? toChinese(record.message) : Promise.resolve(""),
          record.notes ? toChinese(record.notes) : Promise.resolve(""),
        ]);
        if (!messageZh && !notesZh) return;
        await rewriteInquiry({
          ...record,
          ...(messageZh ? { messageZh } : {}),
          ...(notesZh ? { notesZh } : {}),
        });
      } catch (error) {
        console.error("inquiry translation failed", error);
      }
    });

    return NextResponse.json({
      ok: true,
      reference: id.slice(0, 8).toUpperCase(),
      receivedAt,
    });
  } catch (error) {
    console.error("inquiry save failed", error);
    // Distinguish "the lead could not be stored" from "the request was bad": the
    // form shows a WhatsApp/email hand-off for the former, so a suspended Blob
    // store does not turn into a lost customer.
    if (inquiryStorageUnavailable(error)) {
      return NextResponse.json({ ok: false, error: "storage_unavailable" }, { status: 503 });
    }
    return NextResponse.json({ ok: false, error: "save" }, { status: 500 });
  }
}
