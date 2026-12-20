import type { Metadata } from "next";
import { ComingSoon } from "@/components/admin/ComingSoon";

export const metadata: Metadata = { title: "Orders" };

export default function Page() {
  return <ComingSoon title="Orders">See orders and mark them as shipped here.</ComingSoon>;
}
