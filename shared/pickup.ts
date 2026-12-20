import { z } from "zod";

export const PICKUP_EXPIRY_DAYS = [1, 3, 7, 14, 30] as const;

export const pickupLinkInputSchema = z.object({
  label: z.string().trim().min(1, "Required").max(80, "Keep this under 80 characters"),
  address: z.string().trim().min(1, "Required").max(500, "Keep this under 500 characters"),
  expiresInDays: z.number().int().min(1).max(30),
});
export type PickupLinkInput = z.infer<typeof pickupLinkInputSchema>;

export type PickupStatus = "active" | "used" | "expired" | "revoked";

export interface AdminPickupLink {
  id: number;
  token: string;
  label: string;
  address: string;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  usedAt: string | null;
  status: PickupStatus;
}

export function pickupStatus(link: { expiresAt: string; revokedAt: string | null; usedAt: string | null }, now = Date.now()): PickupStatus {
  if (link.revokedAt) return "revoked";
  if (link.usedAt) return "used";
  return Date.parse(link.expiresAt) <= now ? "expired" : "active";
}

export const pickupLines = (address: string) =>
  address
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

export const pickupPath = (token: string) => `/products?pickup=${encodeURIComponent(token)}`;
