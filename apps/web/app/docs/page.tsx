import { docs } from "@/content";
import { DocPage } from "./DocPage";

const [introduction] = docs;
export const metadata = {
  title: "Docs",
  description: introduction?.summary,
};
export default function Introduction() {
  return introduction && <DocPage doc={introduction} />;
}
