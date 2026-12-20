import Link from "next/link";
import { SiteChrome } from "@/components/SiteChrome";

export default function NotFound() {
  // Unmatched URLs render outside the (site) layout.
  return (
    <SiteChrome>
      <div className="container">
        <div className="center">
          <h1>Page not found</h1>
          <p className="muted">Sorry, we couldn't find the page you were looking for.</p>
          <Link href="/" className="btn">
            Back to home
          </Link>
        </div>
      </div>
    </SiteChrome>
  );
}
