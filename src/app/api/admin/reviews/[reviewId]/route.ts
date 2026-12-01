import { assertSameOrigin, jsonError, readJson } from "@/modules/identity/http";
import { moderateReview } from "@/modules/catalog/reviews";

export async function PATCH(request: Request, context: { params: Promise<{ reviewId: string }> }) {
  try {
    assertSameOrigin(request);
    await moderateReview((await context.params).reviewId, await readJson(request));
    return Response.json({ data: { saved: true } });
  } catch (error) { return jsonError(error); }
}
