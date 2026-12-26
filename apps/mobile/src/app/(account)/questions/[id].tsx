import { useLocalSearchParams } from "expo-router";
import { interventionInputSchema } from "@matka/protocol";
import { NotFound } from "../../../screens/NotFound";
import { QuestionScreen } from "../../../screens/Question";

export default function QuestionRoute() {
  const { id } = useLocalSearchParams();
  const known = interventionInputSchema.safeParse({ id });
  // Another one is another screen, with nothing left of this one.
  return known.success ? (
    <QuestionScreen key={known.data.id} id={known.data.id} />
  ) : (
    <NotFound />
  );
}
