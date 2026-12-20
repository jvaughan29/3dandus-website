import type { Metadata } from "next";
import { ComingSoon } from "@/components/admin/ComingSoon";

export const metadata: Metadata = { title: "Site settings" };

export default function Page() {
  return <ComingSoon title="Site settings">Edit the homepage, about page, announcement and shipping settings here.</ComingSoon>;
}
