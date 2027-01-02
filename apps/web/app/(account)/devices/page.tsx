import { DEVICES_PATH } from "@matka/protocol";
import { clerkEnabled } from "@/lib/config";
import { requireSignIn } from "@/lib/session";
import { Devices } from "@/app/devices/Devices";

export const metadata = { title: "Devices" };
export default async function DevicesPage() {
  if (clerkEnabled) await requireSignIn(DEVICES_PATH);
  return <Devices />;
}
