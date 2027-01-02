import agents from "./agents.markdown?raw";
import answer from "./answer.markdown?raw";
import background from "./background.markdown?raw";
import commands from "./commands.markdown?raw";
import follow from "./follow.markdown?raw";
import install from "./install.markdown?raw";
import introduction from "./introduction.markdown?raw";
import phone from "./phone.markdown?raw";
import privacy from "./privacy.markdown?raw";
import selfHosting from "./self-hosting.markdown?raw";
import setup from "./setup.markdown?raw";
import startAgents from "./start-agents.markdown?raw";
import troubleshooting from "./troubleshooting.markdown?raw";

export type Doc = {
  slug: string;
  title: string;
  /** The first paragraph, which the page shows below its title. */
  summary: string;
  /** Everything after the summary, as Markdown. */
  body: string;
};
const doc = (slug: string, title: string, text: string): Doc => {
  const [summary = "", ...rest] = text.trim().split("\n\n");
  return { slug, title, summary, body: rest.join("\n\n") };
};

/** In reading order. "introduction" is /docs itself. */
export const groups = [
  {
    title: "Get started",
    docs: [
      doc("introduction", "Introduction", introduction),
      doc("install", "Install", install),
      doc("setup", "Set up", setup),
      doc("phone", "Phone app", phone),
    ],
  },
  {
    title: "Features",
    docs: [
      doc("follow", "Follow sessions", follow),
      doc("answer", "Answer from anywhere", answer),
      doc("start-agents", "Start agents from elsewhere", startAgents),
      doc("background", "Background runs", background),
    ],
  },
  {
    title: "Reference",
    docs: [
      doc("commands", "Commands", commands),
      doc("agents", "Supported agents", agents),
      doc("privacy", "Privacy", privacy),
      doc("self-hosting", "Your own server", selfHosting),
      doc("troubleshooting", "Troubleshooting", troubleshooting),
    ],
  },
] as const;

export const docs: readonly Doc[] = groups.flatMap((group) => group.docs);
export const pathOf = ({ slug }: Doc) =>
  slug === "introduction" ? "/docs" : `/docs/${slug}`;
/** The page as an agent reads it. */
export const markdownOf = ({ title, summary, body }: Doc) =>
  `# ${title}\n\n${summary}\n\n${body}\n`;
