export const swatchBackground = (c: { hex: string; hex2?: string | null }) =>
  c.hex2 ? `linear-gradient(90deg, ${c.hex} 50%, ${c.hex2} 50%)` : c.hex;
