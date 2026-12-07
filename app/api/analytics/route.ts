import { NextRequest, NextResponse } from "next/server";
/** Disabled-by-default, privacy-preserving aggregate ingestion.
 * Deployments may enable aggregate counts only; no raw events or IPs are stored.
 * This route is explicitly not a third-party analytics proxy.
 */
const EVENTS = new Set(["help_opened","help_topic_viewed","wallet_connect_clicked","allocation_started","payment_started"]);
export async function POST(request: NextRequest) {
  if (request.headers.get("content-type")?.split(";")[0]?.trim() !== "application/json") return NextResponse.json({error:"Unsupported content type"}, {status:415});
  const size = Number(request.headers.get("content-length") ?? 0);
  if (size > 128) return NextResponse.json({error:"Payload too large"}, {status:413});
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({error:"Invalid JSON"}, {status:400}); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({error:"Invalid event"}, {status:400});
  const item = body as Record<string,unknown>;
  if (Object.keys(item).length !== 2 || item.schema !== 1 || typeof item.event !== "string" || !EVENTS.has(item.event)) return NextResponse.json({error:"Event schema rejected"}, {status:400});
  // No persistence, IP extraction, user identifiers, logs, cookies, or third-party forwarding.
  // Aggregate storage may be introduced only after a separate reviewed privacy design.
  return new NextResponse(null, {status:204,headers:{"cache-control":"no-store","referrer-policy":"no-referrer"}});
}
export async function GET() { return NextResponse.json({error:"Not found"}, {status:404}); }
