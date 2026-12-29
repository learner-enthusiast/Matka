import { useLocalSearchParams } from "expo-router";
import { NewAgent } from "../../screens/NewAgent";

export default function NewAgentRoute() {
  const { machine } = useLocalSearchParams();
  return <NewAgent machine={typeof machine === "string" ? machine : ""} />;
}
