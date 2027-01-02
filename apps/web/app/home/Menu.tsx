"use client";
import { useState } from "react";
import Link from "next/link";
import { MenuIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Start } from "./Login";

/** The main links on a small screen. */
export function Menu({
  links,
  current,
}: {
  links: readonly (readonly [string, string])[];
  current?: string | undefined;
}) {
  const [open, setOpen] = useState(false);
  const close = () => {
    setOpen(false);
  };
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            aria-label="Menu"
          />
        }
      >
        <MenuIcon className="size-5" />
      </SheetTrigger>
      <SheetContent className="data-[side=right]:w-full">
        <SheetHeader className="h-16 justify-center px-5">
          <SheetTitle>Menu</SheetTitle>
          <SheetDescription className="sr-only">
            All parts of this site
          </SheetDescription>
        </SheetHeader>
        <nav aria-label="Menu" className="arrive flex flex-col px-5">
          {links.map(([href, name]) => (
            <Link
              key={href}
              href={href}
              aria-current={href === current ? "page" : undefined}
              className="wide flex min-h-16 items-center border-b border-border text-2xl hover:text-ask aria-[current]:text-ask"
              onClick={close}
            >
              {name}
            </Link>
          ))}
        </nav>
        {/* Clerk's dialog opens over the page, so the menu makes room. */}
        <div className="mt-auto flex flex-col p-5" onClick={close}>
          <Start size="lg" />
        </div>
      </SheetContent>
    </Sheet>
  );
}
