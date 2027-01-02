"use client";
import { useState } from "react";
import Link from "next/link";
import { MenuIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

/** The main links on a small screen. */
export function Menu({
  links,
}: {
  links: readonly (readonly [string, string])[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        render={
          <Button
            variant="ghost"
            className="size-10 md:hidden"
            aria-label="Menu"
          />
        }
      >
        <MenuIcon />
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Matka</SheetTitle>
        </SheetHeader>
        <nav aria-label="Menu" className="flex flex-col px-2">
          {links.map(([href, name]) => (
            <Link
              key={href}
              href={href}
              className="rounded-lg px-3 py-3 text-base hover:bg-hover"
              onClick={() => {
                setOpen(false);
              }}
            >
              {name}
            </Link>
          ))}
        </nav>
      </SheetContent>
    </Sheet>
  );
}
