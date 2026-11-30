import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/security/authorization";
import { jsonError } from "@/modules/identity/http";
import { getCurrentActor, IdentityError } from "@/modules/identity/service";
import { readCustomerFile } from "@/modules/storage/customer-files";

export async function GET(_request: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  try {
    const actor = await getCurrentActor();
    if (!actor) throw new IdentityError("UNAUTHENTICATED", "Sign in to view this image.", 401);
    if (actor.role === "ADMIN") requireAdmin(actor);
    const { kind, id } = z.object({ kind: z.enum(["commission", "return"]), id: z.string().uuid() }).parse(await params);
    const owner = actor.role === "CUSTOMER" ? { userId: actor.userId } : {};
    const row = kind === "commission"
      ? await prisma.customAttachment.findFirst({ where: { id, customRequest: owner }, select: { id: true } })
      : await prisma.returnAttachment.findFirst({ where: { id, returnRequest: owner }, select: { id: true } });
    if (!row) throw new IdentityError("NOT_FOUND", "Image not found.", 404);
    const bytes = await readCustomerFile(row.id);
    if (!bytes) throw new IdentityError("FILE_UNAVAILABLE", "The image is unavailable. Contact the studio.", 503);
    return new Response(new Uint8Array(bytes), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (error) { return jsonError(error); }
}
