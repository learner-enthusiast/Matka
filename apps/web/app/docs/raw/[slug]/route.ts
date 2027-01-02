import { docs, markdownOf } from "@/content";

export const dynamic = "force-static";
export const dynamicParams = false;
export const generateStaticParams = () => docs.map(({ slug }) => ({ slug }));

/** A page as Markdown, served as /docs/NAME.md. */
export async function GET(
  _: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const doc = docs.find((one) => one.slug === slug);
  if (!doc) return new Response("No such page\n", { status: 404 });
  return new Response(markdownOf(doc), {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
}
