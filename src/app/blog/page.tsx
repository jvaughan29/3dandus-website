import type { Metadata } from "next";
import Link from "next/link";
import { getPosts } from "@/lib/content";
import { blogImageUrl } from "@/lib/images";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Blog" };

export default function BlogPage() {
  const posts = getPosts();
  return (
    <div className="container">
      <div className="page-title">
        <h1>Blog</h1>
      </div>
      <div className="section--tight">
        {posts.length === 0 && <p className="muted">No posts yet.</p>}
        <div className="grid grid--3">
          {posts.map((post) => (
            <Link key={post.slug} href={`/blog/${post.slug}`} className="card">
              {post.image && (
                <div className="card__media card__media--wide">
                  <img src={blogImageUrl(post.image)} alt="" loading="lazy" />
                </div>
              )}
              <p className="card__date" style={{ marginTop: 12 }}>
                {formatDate(post.date)}
              </p>
              <h3 className="card__title" style={{ marginTop: 2 }}>
                {post.title}
              </h3>
              <p className="card__excerpt">{post.excerpt}</p>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
