export type StoreProduct = {
  id: string;
  slug: string;
  name: string;
  price: string;
  productType: "READY_MADE" | "MADE_TO_ORDER";
  category: string | null;
  imageUrl: string | null;
  imageAlt: string | null;
  availability: string;
  featured: boolean;
  availableQuantity: number | null;
};

export type StoreCollection = {
  name: string;
  description: string;
  slug: string;
  imageUrl: string | null;
};
