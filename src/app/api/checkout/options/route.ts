import { prisma } from "@/lib/db";
import { getCurrentActor } from "@/modules/identity/service";
import { getConfiguredShippingOptions } from "@/modules/shipping/options";

export async function GET() {
  const actor = await getCurrentActor();
  if (!actor || actor.role !== "CUSTOMER") return Response.json({ error: { code: "AUTHENTICATION_REQUIRED", message: "Sign in to continue checkout." } }, { status: 401 });
  const user = await prisma.user.findUnique({ where: { id: actor.userId }, select: { emailVerifiedAt: true } });
  if (!user?.emailVerifiedAt) return Response.json({ error: { code: "EMAIL_VERIFICATION_REQUIRED", message: "Verify your email before checkout." } }, { status: 403 });
  const [addresses, tax] = await Promise.all([
    prisma.address.findMany({ where: { userId: actor.userId }, orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }] }),
    prisma.taxConfiguration.findFirst({ where: { effectiveFrom: { lte: new Date() }, OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: new Date() } }] }, orderBy: { effectiveFrom: "desc" }, select: { vatRegistered: true } }),
  ]);
  const shippingOptions = await getConfiguredShippingOptions();
  return Response.json({ data: { addresses, shippingOptions, canCheckout: addresses.length > 0 && shippingOptions.length > 0, vatRegistered: tax?.vatRegistered ?? false } }, { headers: { "Cache-Control": "private, no-store" } });
}
