import type { Metadata } from "next";
import { getSite } from "@/lib/content";

export const metadata: Metadata = { title: "Instagram" };

export default function InstagramPage() {
  const { instagram } = getSite();
  const profileUrl = instagram.handle ? `https://instagram.com/${instagram.handle}` : "";
  const embedSrc = instagram.embedUrl || (instagram.handle ? `https://www.instagram.com/${instagram.handle}/embed` : "");

  return (
    <div className="container">
      <div className="page-title insta__title">
        <h1>Instagram</h1>
        <p>See what we&rsquo;re making, behind-the-scenes and new designs as they happen.</p>
      </div>
      <div className="section--tight">
        {embedSrc ? (
          <div className="insta">
            <div className="insta__frame">
              <iframe src={embedSrc} title="Instagram feed" loading="lazy" className="insta__iframe" />
            </div>
            {profileUrl && (
              <a className="btn btn--outline btn--sm" href={profileUrl} target="_blank" rel="noopener noreferrer">
                Follow @{instagram.handle}
              </a>
            )}
          </div>
        ) : (
          <p className="muted">Instagram feed coming soon.</p>
        )}
      </div>
    </div>
  );
}
