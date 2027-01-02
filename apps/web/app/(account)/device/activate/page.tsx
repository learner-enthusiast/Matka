import { DEVICE_ACTIVATE_PATH } from "@matka/protocol";
import { clerkEnabled } from "@/lib/config";
import { requireSignIn } from "@/lib/session";
import { ActivateDevice } from "@/app/device/activate/ActivateDevice";

export const metadata = { title: "Pair a machine" };
export default async function ActivatePage() {
  if (clerkEnabled) await requireSignIn(DEVICE_ACTIVATE_PATH);
  return <ActivateDevice />;
}
