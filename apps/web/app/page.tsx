import Link from "next/link";
import { DEVICES_PATH } from "@matka/protocol";
import Welcome from "@matka/welcome";
import Health from "./Health";
export default function Page() {
  return (
    <Welcome>
      <Health />
      <p className="mt-4 text-body">
        <Link
          className="rounded-small text-muted-foreground underline underline-offset-2 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          href={DEVICES_PATH}
        >
          Your devices
        </Link>
      </p>
    </Welcome>
  );
}
