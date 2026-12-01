export function POST() {
  return Response.json({ error: { code: "USE_ACCOUNT_PREFERENCES", message: "Subscribe from Email preferences in your verified customer account." } }, { status: 410 });
}
