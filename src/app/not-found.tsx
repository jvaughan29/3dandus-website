import Link from "next/link";

export default function NotFound() {
  return (
    <div className="container">
      <div className="center">
        <h1>Page not found</h1>
        <p className="muted">Sorry, we couldn't find the page you were looking for.</p>
        <Link href="/" className="btn">
          Back to home
        </Link>
      </div>
    </div>
  );
}
