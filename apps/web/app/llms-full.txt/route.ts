import { docs, markdownOf } from "@/content";

export const dynamic = "force-static";
export const GET = () =>
  new Response(docs.map(markdownOf).join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
