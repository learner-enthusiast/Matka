import { DEVICES_PATH } from "@matka/protocol";
import { clerkEnabled } from "../../lib/config";
import { requireSignIn } from "../../lib/session";
import { AccountPage } from "../AccountPage";
import { Devices } from "./Devices";

export const metadata = { title: "Devices · Matka" };
export default async function DevicesPage() {
  if (clerkEnabled) await requireSignIn(DEVICES_PATH);
  return (
    <AccountPage current={DEVICES_PATH}>
      <Devices />
    </AccountPage>
  );
}
