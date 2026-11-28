import { jsonError, assertSameOrigin } from "@/modules/identity/http";
import { destroySession } from "@/modules/identity/service";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await destroySession();
    return Response.json({ data: { signedOut: true } });
  } catch (error) {
    return jsonError(error);
  }
}
