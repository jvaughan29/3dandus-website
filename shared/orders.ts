import { z } from "zod";

export interface OrderItem {
  productName: string;
  colour: string;
  size: string | null;
  quantity: number;
  unitPriceCents: number;
}

export interface AdminOrder {
  id: string;
  paidAt: string | null;
  email: string | null;
  name: string | null;
  phone: string | null;
  address: string[];
  pickupAddress: string[] | null;
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  shipped: boolean;
  shippedAt: string | null;
  trackingNumber: string | null;
  refundedAt: string | null;
  items: OrderItem[];
}

export const shippingUpdateSchema = z.object({
  shipped: z.boolean(),
  trackingNumber: z
    .string()
    .trim()
    .max(100, "Keep this under 100 characters")
    .nullish()
    .transform((v) => v || null),
});
export type ShippingUpdate = z.infer<typeof shippingUpdateSchema>;

interface StripeShipping {
  name?: string | null;
  address?: { line1?: string | null; line2?: string | null; city?: string | null; state?: string | null; postal_code?: string | null; country?: string | null } | null;
}

/** The delivery address as display lines, from the JSON Stripe provided at checkout. */
export function addressLines(stored: string | null): string[] {
  if (!stored) return [];
  let shipping: StripeShipping | null;
  try {
    shipping = JSON.parse(stored) as StripeShipping | null;
  } catch {
    return [];
  }
  const a = shipping?.address;
  if (!a) return [];
  return [shipping?.name, a.line1, a.line2, [a.city, a.state, a.postal_code].filter(Boolean).join(" "), a.country].filter((l): l is string => Boolean(l));
}
