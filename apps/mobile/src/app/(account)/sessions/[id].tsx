import { useLocalSearchParams } from "expo-router";
import { sessionInputSchema } from "@matka/protocol";
import { NotFound } from "../../../screens/NotFound";
import { SessionScreen } from "../../../screens/Session";

export default function SessionRoute() {
  const { id } = useLocalSearchParams();
  const known = sessionInputSchema.safeParse({ sessionId: id });
  // Another one is another screen, with nothing left of this one.
  return known.success ? (
    <SessionScreen key={known.data.sessionId} id={known.data.sessionId} />
  ) : (
    <NotFound />
  );
}
