import { DEVICE_ACTIVATE_PATH } from "@matka/protocol";
import { clerkEnabled } from "../../../lib/config";
import { requireSignIn } from "../../../lib/session";
import { AccountPage } from "../../AccountPage";
import { ActivateDevice } from "./ActivateDevice";

export const metadata = { title: "Pair a machine · Matka" };
export default async function ActivatePage() {
  if (clerkEnabled) await requireSignIn(DEVICE_ACTIVATE_PATH);
  return (
    <AccountPage current={DEVICE_ACTIVATE_PATH}>
      <ActivateDevice />
    </AccountPage>
  );
}
