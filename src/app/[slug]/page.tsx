import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPage, getPages } from "@/lib/content";

export const dynamicParams = false;

export function generateStaticParams() {
  return getPages().map((p) => ({ slug: p.slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = getPage((await params).slug);
  return page ? { title: page.title } : {};
}

export default async function ContentPage({ params }: Props) {
  const page = getPage((await params).slug);
  if (!page) notFound();

  return (
    <div className="container">
      <div className="page-title">
        <h1>{page.title}</h1>
      </div>
      <div className="section--tight prose" dangerouslySetInnerHTML={{ __html: page.html }} />
    </div>
  );
}
