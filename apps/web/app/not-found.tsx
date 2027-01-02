import Link from "next/link";
import { SESSIONS_PATH } from "@matka/protocol";
import { buttonVariants } from "@/components/ui/button";
import { Frame } from "./home/Frame";
import { Missing } from "./Missing";

export const metadata = { title: "Page not found" };
export default function NotFound() {
  return (
    <Frame>
      <div className="shell">
        <Missing
          title="This page is not here"
          text="The address is wrong, or the page has moved. One of these may help."
        >
          <Link href="/" className={buttonVariants()}>
            Home
          </Link>
          <Link href="/docs" className={buttonVariants({ variant: "outline" })}>
            Docs
          </Link>
          <Link
            href="/downloads"
            className={buttonVariants({ variant: "outline" })}
          >
            Downloads
          </Link>
          <Link
            href={SESSIONS_PATH}
            className={buttonVariants({ variant: "outline" })}
          >
            Your sessions
          </Link>
        </Missing>
      </div>
    </Frame>
  );
}
