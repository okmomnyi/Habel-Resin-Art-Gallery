import { prisma } from "@/lib/db";
import { requireAdminPageActor } from "@/modules/admin/auth";
import { ExternalSaleEntry } from "@/components/admin/ExternalSaleEntry";

export default async function AdminExternalSalesPage() {
  await requireAdminPageActor();
  const [products, recent] = await Promise.all([
    prisma.product.findMany({ where: { productType: "READY_MADE", stockTrackingEnabled: true, deletedAt: null }, include: { inventory: { where: { variantId: null }, take: 1 } }, orderBy: { name: "asc" } }),
    prisma.externalSale.findMany({ take: 30, orderBy: { soldAt: "desc" }, include: { createdBy: { select: { name: true } }, items: true } }),
  ]);
  const options = products.filter((p) => p.inventory[0] && p.inventory[0].quantityOnHand - p.inventory[0].quantityReserved > 0).map((p) => ({ id: p.id, name: p.name, sku: p.sku, price: p.price.toFixed(2) }));
  return <div><p className="text-[10px] uppercase tracking-[0.2em] text-sage">Sales channels</p><h1 className="mt-2 font-serif text-4xl">External sales</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Record a sale made on social media, at an exhibition, or directly. Inventory is checked and deducted with a movement record.</p>
    <div className="mt-8 grid gap-8 xl:grid-cols-[360px_1fr]"><section className="h-fit border border-border bg-surface p-5"><h2 className="font-serif text-2xl">Record a sale</h2>{options.length ? <div className="mt-5"><ExternalSaleEntry products={options}/></div> : <p className="mt-4 text-sm text-muted">No ready-made artwork currently has available stock.</p>}</section>
      <section><h2 className="font-serif text-2xl">Recent sales</h2><div className="mt-4 overflow-x-auto border border-border bg-surface"><table className="w-full min-w-[640px] text-left text-sm"><thead className="border-b border-border text-[10px] uppercase tracking-wider text-muted"><tr><th className="p-3">Reference</th><th className="p-3">Date</th><th className="p-3">Channel</th><th className="p-3">Items</th><th className="p-3">Total</th></tr></thead><tbody className="divide-y divide-border">{recent.map((sale) => <tr key={sale.id}><td className="p-3">{sale.saleReference}</td><td className="p-3">{sale.soldAt.toLocaleDateString("en-KE")}</td><td className="p-3">{sale.channel.replaceAll("_", " ")}</td><td className="p-3">{sale.items.map((item) => `${item.quantity} × ${item.productNameSnapshot}`).join(", ")}</td><td className="p-3">KSh {sale.sellingPriceTotal.toFixed(2)}</td></tr>)}{!recent.length && <tr><td colSpan={5} className="p-4 text-muted">No external sales recorded.</td></tr>}</tbody></table></div></section>
    </div>
  </div>;
}
