import { Prisma } from "@/generated/prisma";
import { prisma } from "@/lib/db";

export function isCheckoutConflict(error: unknown) {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (error.code === "P2034" || error.code === "P2002") return true;
  // The pg adapter wraps serialization conflicts from guarded raw inventory updates in P2010.
  const adapter = error.meta?.driverAdapterError;
  return error.code === "P2010" && adapter instanceof Error && adapter.message === "TransactionWriteConflict";
}

/** Only retry the DB work: no external calls or payment prompts inside this callback. */
export async function checkoutTransaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await prisma.$transaction(work, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (!isCheckoutConflict(error) || attempt >= 5) throw error;
      // Immediate retries can take another stale snapshot while the winning checkout is still committing.
      await new Promise(resolve => setTimeout(resolve, 25 * 2 ** (attempt - 1) + Math.random() * 25));
    }
  }
}
