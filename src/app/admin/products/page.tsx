import type { Metadata } from "next";
import { ComingSoon } from "@/components/admin/ComingSoon";

export const metadata: Metadata = { title: "Products" };

export default function Page() {
  return <ComingSoon title="Products">Add and edit products, prices, sizes, colours and photos here.</ComingSoon>;
}
