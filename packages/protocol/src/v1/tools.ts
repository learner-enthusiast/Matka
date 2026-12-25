import { z } from "zod";

/** Tool names can be private, so only these groups leave the machine. */
export const toolCategorySchema = z.enum([
  ...["shell", "read", "edit", "search", "web", "agent", "mcp", "other"],
] as const);
export type ToolCategory = z.infer<typeof toolCategorySchema>;
