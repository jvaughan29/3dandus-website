"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { AdminApiError, adminFetch } from "@/lib/admin-api";
import { PublishBar } from "./PublishBar";

const NAV = [
  { href: "/admin/products", label: "Products" },
  { href: "/admin/colours", label: "Colours" },
  { href: "/admin/site", label: "Site settings" },
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/emails", label: "Emails" },
  { href: "/admin/pickup", label: "Pickup links" },
];

interface AdminSession {
  email: string;
}
const SessionContext = createContext<AdminSession | null>(null);
export const useAdminSession = () => {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useAdminSession must be used inside AdminShell");
  return session;
};

type State = { status: "loading" } | { status: "ready"; session: AdminSession } | { status: "error"; code: number; message: string };

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [state, setState] = useState<State>({ status: "loading" });

  const load = useCallback(() => {
    setState({ status: "loading" });
    adminFetch<AdminSession>("/me").then(
      (session) => setState({ status: "ready", session }),
      (err: unknown) =>
        setState({
          status: "error",
          code: err instanceof AdminApiError ? err.status : 0,
          message: err instanceof Error ? err.message : "Something went wrong.",
        }),
    );
  }, []);
  useEffect(load, [load]);

  if (state.status !== "ready") {
    return (
      <div className="admin admin--centered">
        <div className="admin-card admin-gate">
          <img src="/images/logo.webp" alt="3D&US" width={1000} height={372} className="admin-gate__logo" />
          {state.status === "loading" ? (
            <p className="muted" role="status">Checking your sign-in…</p>
          ) : (
            <>
              <h1>{state.code === 403 ? "No access" : state.code === 401 ? "Sign in required" : "Something went wrong"}</h1>
              <p>{state.message}</p>
              {state.code === 401 && <p className="muted">Reload the page to sign in with your email.</p>}
              <button type="button" className="btn" onClick={() => (state.code === 401 ? location.reload() : load())}>
                {state.code === 401 ? "Reload" : "Try again"}
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <SessionContext.Provider value={state.session}>
      <div className="admin">
        <header className="admin-top">
          <Link href="/admin" className="admin-top__brand" aria-label="Admin home">
            <img src="/images/logo.webp" alt="3D&US" width={1000} height={372} />
            <span>Admin</span>
          </Link>
          <div className="admin-top__right">
            <PublishBar />
            <span className="admin-top__email">{state.session.email}</span>
            <a href="/" className="admin-top__link" target="_blank" rel="noreferrer">
              View site ↗
            </a>
          </div>
        </header>
        <div className="admin-body">
          <nav className="admin-nav" aria-label="Admin sections">
            {NAV.map((item) => (
              <Link key={item.href} href={item.href} className="admin-nav__link" aria-current={pathname.startsWith(item.href) ? "page" : undefined}>
                {item.label}
              </Link>
            ))}
          </nav>
          <main className="admin-main">{children}</main>
        </div>
      </div>
    </SessionContext.Provider>
  );
}
