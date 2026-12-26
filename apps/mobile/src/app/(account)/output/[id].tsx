import { useLocalSearchParams } from "expo-router";
import { sessionInputSchema } from "@matka/protocol";
import { NotFound } from "../../../screens/NotFound";
import { OutputScreen } from "../../../screens/Output";

export default function OutputRoute() {
  const { id } = useLocalSearchParams();
  const known = sessionInputSchema.safeParse({ sessionId: id });
  return known.success ? (
    <OutputScreen key={known.data.sessionId} id={known.data.sessionId} />
  ) : (
    <NotFound />
  );
}
