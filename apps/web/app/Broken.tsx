"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Missing } from "./Missing";
import { Button } from "./ui";

/** A page that failed while it was drawn. */
export default function Broken({ retry }: { retry: () => void }) {
  const [pending, start] = useTransition();
  const [tries, setTries] = useState(0);
  return (
    <div role="alert">
      <Missing
        title="Matka could not load this page"
        text={
          tries
            ? "That did not help. Check your connection, or reload the page in a minute."
            : "Try again, or go back to the start."
        }
      >
        <Button
          pending={pending}
          onClick={() => {
            setTries(tries + 1);
            start(retry);
          }}
        >
          Try again
        </Button>
        <Link href="/" className={buttonVariants({ variant: "outline" })}>
          Home
        </Link>
      </Missing>
    </div>
  );
}
