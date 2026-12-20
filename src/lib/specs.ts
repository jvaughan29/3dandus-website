import type { ProductRecord } from "@shared/schema";

export interface Spec {
  label: string;
  value: string;
}

type Measured = Pick<ProductRecord, "lengthCm" | "widthCm" | "heightCm" | "diameterCm" | "dimensionsNote">;

const num = (n: number) => String(Math.round(n * 100) / 100);

export const formatHours = (hours: number) => `${num(hours)} ${hours === 1 ? "hour" : "hours"}`;

export function formatDimensions(p: Measured): string | null {
  const parts = [
    p.lengthCm != null && `${num(p.lengthCm)} cm long`,
    p.widthCm != null && `${num(p.widthCm)} cm wide`,
    p.heightCm != null && `${num(p.heightCm)} cm high`,
    p.diameterCm != null && `${num(p.diameterCm)} cm diameter`,
  ].filter(Boolean);
  const measured = parts.join(" × ");
  return [measured, p.dimensionsNote].filter(Boolean).join(", ") || null;
}

export function buildSpecs(p: Measured & Pick<ProductRecord, "includes" | "printTimeHours" | "sizes">): Spec[] {
  const specs: Spec[] = [];
  if (p.includes) specs.push({ label: "Includes", value: p.includes });
  const dimensions = formatDimensions(p);
  if (dimensions) specs.push({ label: "Dimensions", value: dimensions });
  if (p.printTimeHours != null) specs.push({ label: "Print time", value: formatHours(p.printTimeHours) });
  for (const s of p.sizes) {
    const bits = [s.heightCm != null && `${num(s.heightCm)} cm high`, s.printTimeHours != null && `${formatHours(s.printTimeHours)} print time`].filter(Boolean);
    if (bits.length) specs.push({ label: s.name, value: bits.join(", ") });
  }
  return specs;
}
