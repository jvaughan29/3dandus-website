import type { Metadata } from "next";
import { ComingSoon } from "@/components/admin/ComingSoon";

export const metadata: Metadata = { title: "Colours" };

export default function Page() {
  return <ComingSoon title="Colours">Manage the colour palette, including two-tone colours, here.</ComingSoon>;
}
