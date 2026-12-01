import { assertSameOrigin, jsonError, readJson } from "@/modules/identity/http";
import { submitReview } from "@/modules/catalog/reviews";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await submitReview(await readJson(request));
    return Response.json({ message: "Thank you. Your review is awaiting moderation." }, { status: 201 });
  } catch (error) { return jsonError(error); }
}
