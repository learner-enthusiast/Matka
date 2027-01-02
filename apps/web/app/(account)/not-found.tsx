import Link from "next/link";
import { DEVICES_PATH, SESSIONS_PATH } from "@matka/protocol";
import { buttonVariants } from "@/components/ui/button";
import { Missing } from "../Missing";

export const metadata = { title: "Not found" };
export default function NotFound() {
  return (
    <Missing
      title="This page is not here"
      text="The address may be cut off. Open the session from your list instead."
    >
      <Link href={SESSIONS_PATH} className={buttonVariants()}>
        All sessions
      </Link>
      <Link
        href={DEVICES_PATH}
        className={buttonVariants({ variant: "outline" })}
      >
        Devices
      </Link>
    </Missing>
  );
}
