import type { ReactNode } from "react";
import { groups, pathOf } from "@/content";
import { Frame } from "../home/Frame";
import { DocsNav } from "./Nav";

export default function DocsLayout({ children }: { children: ReactNode }) {
  return (
    <Frame current="/docs">
      <div className="shell lg:grid lg:grid-cols-[13.5rem_minmax(0,1fr)] lg:gap-12">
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
