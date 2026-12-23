import { createRoot } from "react-dom/client";
import Welcome from "@matka/welcome";
const root = document.getElementById("root");
if (!root) throw new Error("Missing application root");
createRoot(root).render(<Welcome />);
