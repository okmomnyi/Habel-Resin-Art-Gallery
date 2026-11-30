import { z } from "zod";
import { getPublicProductsByIds } from "@/modules/catalog/storefront";
import { jsonError } from "@/modules/identity/http";

export async function GET(request: Request) {
  try {
    const ids = z.array(z.string().uuid()).min(1).max(40).parse(new URL(request.url).searchParams.getAll("id"));
    const products = await getPublicProductsByIds(ids);
    const available = new Map(products.map(product => [product.id, product.availableQuantity]));
    for (const id of ids) if (!available.has(id)) available.set(id, 0);
    const limits = Object.fromEntries(available);
    return Response.json({ data: limits }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return jsonError(error); }
}
