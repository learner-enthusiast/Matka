import { notFound } from "next/navigation";
import { docs, pathOf } from "@/content";
import { DocPage } from "../DocPage";

type Props = { params: Promise<{ slug: string }> };

// The introduction is /docs itself.
const pages = docs.slice(1);
const pageOf = async ({ params }: Props) => {
  const { slug } = await params;
  return pages.find((doc) => doc.slug === slug);
};

export const dynamicParams = false;
export const generateStaticParams = () => pages.map(({ slug }) => ({ slug }));
export async function generateMetadata(props: Props) {
  const doc = await pageOf(props);
  return doc
    ? {
        title: { absolute: `${doc.title} · Matka docs` },
        description: doc.summary.replaceAll("`", ""),
        alternates: {
          canonical: pathOf(doc),
          types: { "text/markdown": `${pathOf(doc)}.md` },
        },
      }
    : {};
}
export default async function Guide(props: Props) {
  const doc = await pageOf(props);
  if (!doc) notFound();
  return <DocPage doc={doc} />;
}
