import { ContactDeliveryError, sendContactEnquiry } from "@/modules/communications/contact";
import { assertSameOrigin, jsonError } from "@/modules/identity/http";
import { rateLimitIdentity, requestClientKey } from "@/modules/identity/rate-limit";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await rateLimitIdentity(`contact:ip:${requestClientKey(request)}`, { limit: 5, windowMs: 60 * 60 * 1000 });
    await sendContactEnquiry(await request.json());
    return Response.json({ data: { accepted: true } }, { status: 201 });
  } catch (error) {
    if (error instanceof ContactDeliveryError) return Response.json({ error: { code: "CONTACT_UNAVAILABLE", message: error.message } }, { status: error.status });
    return jsonError(error);
  }
}
