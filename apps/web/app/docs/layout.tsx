import type { ReactNode } from "react";
import { groups, pathOf } from "@/content";
import { Frame } from "../home/Frame";
import { DocsNav } from "./Nav";

export default function DocsLayout({ children }: { children: ReactNode }) {
  return (
    <Frame>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10">
        <DocsNav
          groups={groups.map(({ title, docs }) => ({
            title,
            links: docs.map((doc) => ({ href: pathOf(doc), title: doc.title })),
          }))}
        />
        {children}
      </div>
    </Frame>
  );
}
