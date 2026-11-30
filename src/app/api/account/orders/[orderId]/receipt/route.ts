import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/security/authorization";
import { jsonError } from "@/modules/identity/http";
import { getCurrentActor, IdentityError } from "@/modules/identity/service";
import { readCustomerFile } from "@/modules/storage/customer-files";

export async function GET(_request: Request, { params }: { params: Promise<{ orderId: string }> }) {
  try {
    const actor = await getCurrentActor();
    if (!actor) throw new IdentityError("UNAUTHENTICATED", "Sign in to download a receipt.", 401);
    if (actor.role === "ADMIN") requireAdmin(actor);
    const id = z.string().uuid().parse((await params).orderId);
    const job = await prisma.notificationLog.findFirst({ where: {
      orderId: id, provider: "commerce-brevo", notificationType: "PAYMENT_CONFIRMATION", ...(actor.role === "CUSTOMER" ? { userId: actor.userId } : {}),
    }, select: { id: true, order: { select: { orderNumber: true } } } });
    if (!job?.order) throw new IdentityError("NOT_FOUND", "No receipt is available for this order.", 404);
    const bytes = await readCustomerFile(job.id);
    if (!bytes) throw new IdentityError("RECEIPT_PENDING", "Your payment is recorded. The receipt is being prepared; please try again later.", 503);
    return new Response(new Uint8Array(bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="Receipt-${encodeURIComponent(job.order.orderNumber)}.pdf"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (error) { return jsonError(error); }
}
