import { docs } from "@/content";
import { DocPage } from "./DocPage";

const [introduction] = docs;
export const metadata = {
  title: "Docs · Matka",
  description: introduction?.summary,
};
export default function Introduction() {
  return introduction && <DocPage doc={introduction} />;
}
