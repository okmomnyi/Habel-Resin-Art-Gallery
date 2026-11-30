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
  return <div>
    <header>
      <p className="text-[10px] uppercase tracking-[0.2em] text-sage">Sales channels</p>
      <h1 className="mt-2 font-serif text-4xl">External sales</h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Record a sale made on social media, at an exhibition, or directly. Recording a sale deducts the items from stock.</p>
    </header>
    <div className="mt-8 grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <section aria-labelledby="record-sale" className="min-w-0 border border-border bg-surface">
        <h2 id="record-sale" className="border-b border-border px-4 py-4 font-serif text-2xl sm:px-5">Record a sale</h2>
        <div className="p-4 sm:p-5"><ExternalSaleEntry products={options}/></div>
      </section>
      <section aria-labelledby="recent-sales" className="@container min-w-0 border border-border bg-surface">
        <h2 id="recent-sales" className="border-b border-border px-4 py-4 font-serif text-2xl sm:px-5">Recent sales</h2>
        {recent.length === 0 ? <p className="p-4 text-sm text-muted sm:p-5">No external sales recorded yet.</p> :
          <table aria-labelledby="recent-sales" className="w-full table-fixed text-left text-sm">
            <thead className="border-b border-border bg-ivory text-xs font-medium text-muted">
              <tr><th scope="col" className="px-4 py-3">Sale details</th><th scope="col" className="hidden px-4 py-3 @lg:table-cell">Artwork</th><th scope="col" className="w-28 px-4 py-3 text-right">Total</th></tr>
            </thead>
            <tbody className="divide-y divide-border">
              {recent.map((sale) => {
                const items = <ul>{sale.items.map(item => <li key={item.id}>{item.quantity} × {item.productNameSnapshot}</li>)}</ul>;
                return <tr key={sale.id} className="align-top wrap-anywhere">
                  <td className="px-4 py-3">
                    <span className="font-semibold">{sale.saleReference}</span>
                    <div className="mt-1 text-xs leading-5 text-muted"><time dateTime={sale.soldAt.toISOString()}>{sale.soldAt.toLocaleDateString("en-KE")}</time> · {sale.channel.replaceAll("_", " ")}</div>
                    <div className="mt-2 @lg:hidden"><span className="sr-only">Artwork: </span>{items}</div>
                  </td>
                  <td className="hidden px-4 py-3 @lg:table-cell">{items}</td>
                  <td className="px-4 py-3 text-right font-medium tabular-nums">KSh {sale.sellingPriceTotal.toFixed(2)}</td>
                </tr>;
              })}
            </tbody>
          </table>}
      </section>
    </div>
  </div>;
}
