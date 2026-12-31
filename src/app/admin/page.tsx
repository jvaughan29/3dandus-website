"use client";

import Link from "next/link";
import { useAdminSession } from "@/components/admin/AdminShell";

const SECTIONS = [
  { href: "/admin/products", title: "Products", body: "Add and edit products, prices, sizes, colours and photos." },
  { href: "/admin/colours", title: "Colours", body: "The colour palette products can be offered in, including two-tone options." },
  { href: "/admin/site", title: "Site settings", body: "Homepage, about page, announcement bar, shipping and the pause switch." },
  { href: "/admin/orders", title: "Orders", body: "See incoming orders and mark them as shipped." },
  { href: "/admin/emails", title: "Emails", body: "Draft, schedule and send announcements to your subscriber list." },
];

export default function AdminHome() {
  const { email } = useAdminSession();
  return (
    <>
      <div className="admin-pagehead">
        <div>
          <h1>Welcome</h1>
          <p className="muted">Signed in as {email}</p>
        </div>
      </div>
      <div className="admin-grid">
        {SECTIONS.map((s) => (
          <Link key={s.href} href={s.href} className="admin-card admin-tile">
            <h2>{s.title}</h2>
            <p className="muted">{s.body}</p>
          </Link>
        ))}
      </div>
    </>
  );
}
