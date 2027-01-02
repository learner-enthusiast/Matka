import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { docs, pathOf } from "@/content";
import { Missing } from "../Missing";

const wanted = ["install", "setup", "commands", "troubleshooting"];

export const metadata = { title: "Guide not found" };
/** Beside the list of all guides, which stays. */
export default function NotFound() {
  return (
    <Missing
      title="There is no such guide"
      text="It may have a new name. Search the docs, or open one of these."
    >
      {docs
        .filter(({ slug }) => wanted.includes(slug))
        .map((doc) => (
          <Link
            key={doc.slug}
            href={pathOf(doc)}
            className={buttonVariants({ variant: "outline" })}
          >
            {doc.title}
          </Link>
        ))}
    </Missing>
  );
}
