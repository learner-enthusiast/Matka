import { useLocalSearchParams } from "expo-router";
import { activityInputSchema } from "@matka/protocol";
import { ActivityScreen } from "../../../screens/Activity";
import { NotFound } from "../../../screens/NotFound";

/** Of one machine. */
export default function ActivityRoute() {
  const { id } = useLocalSearchParams();
  const known = activityInputSchema.safeParse({ deviceId: id });
  return known.success && known.data.deviceId ? (
    <ActivityScreen key={known.data.deviceId} deviceId={known.data.deviceId} />
  ) : (
    <NotFound />
  );
}
