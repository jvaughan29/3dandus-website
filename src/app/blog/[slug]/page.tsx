import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPost, getPosts } from "@/lib/content";
import { formatDate } from "@/lib/format";
import { blogImageUrl } from "@/lib/images";

export const dynamicParams = false;

export function generateStaticParams() {
  return getPosts().map((p) => ({ slug: p.slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = getPost((await params).slug);
  if (!post) return {};
  return {
    title: post.title,
    description: post.excerpt,
    openGraph: post.image ? { images: [blogImageUrl(post.image)] } : undefined,
  };
}

export default async function PostPage({ params }: Props) {
  const post = getPost((await params).slug);
  if (!post) notFound();

  return (
    <div className="container">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link href="/blog">Blog</Link> / {post.title}
      </nav>
      <article className="page-title">
        <p className="card__date">{formatDate(post.date)}</p>
        <h1>{post.title}</h1>
        {post.image && <img src={blogImageUrl(post.image)} alt="" style={{ borderRadius: "var(--radius)", margin: "24px 0", maxWidth: 900, width: "100%" }} />}
        <div className="prose" dangerouslySetInnerHTML={{ __html: post.html }} />
      </article>
    </div>
  );
}
