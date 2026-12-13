import type { Metadata } from "next";
import { InstagramGrid } from "@/components/InstagramGrid";
import { getSite } from "@/lib/content";

export const metadata: Metadata = { title: "Instagram" };

export default function InstagramPage() {
  const { instagram } = getSite();
  const profileUrl = instagram.handle ? `https://instagram.com/${instagram.handle}` : "";

  return (
    <div className="container">
      <div className="page-title insta__title">
        <h1>Instagram</h1>
        {instagram.intro && <p>{instagram.intro}</p>}
      </div>
      <div className="section--tight">
        <InstagramGrid>
          {profileUrl && (
            <a className="btn btn--outline btn--sm" href={profileUrl} target="_blank" rel="noopener noreferrer">
              Follow @{instagram.handle}
            </a>
          )}
        </InstagramGrid>
      </div>
    </div>
  );
}
