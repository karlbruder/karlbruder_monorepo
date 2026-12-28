export type CatalogProduct = {
  id: number;
  name: string;
  description: string;
  is_active: boolean;
  price_id: number | null;
  amount: string | number | null;
  currency: string | null;
};

export type PriceRecord = {
  id: number;
  amount: string | number;
  currency: string;
  is_active: boolean;
  is_current: boolean;
  created_at: string;
};

export type ProductDetails = { name: string; description: string };

export type NewProduct = ProductDetails & { amount: string };
