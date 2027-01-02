import { makeVisible, redact } from "@matka/adapters";
import {
  interventionRequestSchema,
  type InterventionRequest,
} from "@matka/protocol";
import { z } from "zod";

type Item = {
  text: string;
  header?: string | undefined;
  options: { label: string; description?: string | undefined }[];
  multiple: boolean;
};
/** What an agent asks its person, and how it wants to hear the answer. */
export type Asked = {
  questions: Item[];
  /** One answer for each question. Undefined when nobody gave any. */
  reply: (answers: readonly string[] | undefined) => unknown;
};
type Request = Extract<InterventionRequest, { kind: "question" }>;

/** How options are joined in one answer, here and on the website. */
const SEPARATOR = ", ";
const MAX_HEADER = 60;

/** Which options an answer names, or nothing if it says something else. */
function named(
  { options, multiple }: Item,
  answer: string,
): number[] | undefined {
  const at = (text: string) => options.findIndex(({ label }) => label === text);
  if (at(answer) !== -1) return [at(answer)];
  if (!multiple) return undefined;
  // A label can hold the separator itself, so the longest match goes first.
  const parts = answer.split(SEPARATOR);
  const found: number[] = [];
  for (let from = 0; from < parts.length;) {
    let to = parts.length;
    while (to > from && at(parts.slice(from, to).join(SEPARATOR)) === -1) to--;
    if (to === from) return undefined;
    found.push(at(parts.slice(from, to).join(SEPARATOR)));
    from = to;
  }
  return [...new Set(found)];
}

const choice = z.looseObject({
  const: z.string(),
  title: z.string().nullish(),
  description: z.string().nullish(),
});
const choices = {
  enum: z.array(z.string()).nullish(),
  enumNames: z.array(z.string()).nullish(),
  oneOf: z.array(choice).nullish(),
  anyOf: z.array(choice).nullish(),
};
const fieldSchema = z.looseObject({
  type: z.enum(["string", "number", "integer", "boolean", "array"]),
  title: z.string().nullish(),
  description: z.string().nullish(),
  items: z.looseObject(choices).nullish(),
  ...choices,
});
type Field = z.infer<typeof fieldSchema>;
const formSchema = z.looseObject({
  mode: z.literal("form").optional(),
  message: z.string(),
  requestedSchema: z.looseObject({
    properties: z.record(z.string(), fieldSchema),
  }),
});

const offeredBy = (field: Field) => {
  const from = field.type === "array" ? (field.items ?? {}) : field;
  const listed = from.oneOf ?? from.anyOf;
  if (listed)
    return listed.map((one) => ({
      value: one.const,
      label: one.title ?? one.const,
      description: one.description ?? undefined,
    }));
  return (from.enum ?? []).map((value, index) => ({
    value,
    label: from.enumNames?.[index] ?? value,
    description: undefined,
  }));
};

/** What Antigravity says above every form. */
const NOTHING_SAID = "The agent has a question.";

/** A form, as the protocol itself has it. Copilot and Antigravity use it. */
function form(params: unknown): Asked | undefined {
  const parsed = formSchema.safeParse(params);
  if (!parsed.success) return undefined;
  const { message, requestedSchema } = parsed.data;
  const { properties } = requestedSchema;
  const said = message.trim() === NOTHING_SAID ? "" : message.trim();
  // Antigravity has a second field for an answer that is not in the list.
  const isOther = (key: string) => {
    const of = key.endsWith("_other") && properties[key.slice(0, -6)];
    return !!of && offeredBy(of).length > 0;
  };
  const keys = Object.keys(properties).filter((key) => !isOther(key));
  const fields = keys.flatMap((key, index) => {
    const field = properties[key];
    if (!field) return [];
    const offered =
      field.type === "boolean"
        ? ["Yes", "No"].map((label) => ({
            ...{ label, value: label, description: undefined },
          }))
        : offeredBy(field);
    const title = field.title ?? undefined;
    const own = [title ?? key, field.description].filter(Boolean).join("\n");
    const isOnly = keys.length === 1 && said !== "";
    const item: Item = {
      text: isOnly
        ? [said, field.description].filter(Boolean).join("\n")
        : [index === 0 ? said : "", own].filter(Boolean).join("\n\n"),
      header: isOnly ? title : undefined,
      options: offered.map(({ label, description }) => ({
        ...{ label, description },
      })),
      multiple: field.type === "array",
    };
    return [{ key, field, offered, item }];
  });
  if (!fields.length) return undefined;
  return {
    questions: fields.map(({ item }) => item),
    reply: (answers) => {
      if (!answers) return { action: "cancel" };
      const content: Record<string, unknown> = {};
      fields.forEach(({ key, field, offered, item }, index) => {
        const answer = answers[index] ?? "";
        const picked = named(item, answer)?.flatMap(
          (at) => offered[at]?.value ?? [],
        );
        const other = `${key}_other`;
        if (!picked && offered.length && properties[other]) {
          content[other] = answer;
          return;
        }
        switch (field.type) {
          case "array":
            content[key] = picked ?? [answer];
            return;
          case "boolean":
            content[key] = /^(?:y|yes|true)$/iu.test(answer.trim());
            return;
          case "number":
          case "integer":
            content[key] = Number.isFinite(Number(answer))
              ? Number(answer)
              : answer;
            return;
          case "string":
            content[key] = picked?.[0] ?? answer;
        }
      });
      return { action: "accept", content };
    },
  };
}

const optionSchema = z.looseObject({
  id: z.string().optional(),
  label: z.string(),
  description: z.string().nullish(),
});
const grokSchema = z.looseObject({
  questions: z
    .array(
      z.looseObject({
        question: z.string(),
        header: z.string().nullish(),
        options: z.array(optionSchema).default([]),
        multiSelect: z.boolean().nullish(),
      }),
    )
    .min(1),
});
const optionOf = ({ label, description }: z.infer<typeof optionSchema>) => ({
  ...{ label, description: description ?? undefined },
});

/** Grok matches answers by the text of the question. */
function grok(params: unknown): Asked | undefined {
  const parsed = grokSchema.safeParse(params);
  if (!parsed.success) return undefined;
  const { questions } = parsed.data;
  const texts = questions.map(({ question }) => question);
  if (new Set(texts).size !== texts.length) return undefined;
  const items = questions.map((one) => ({
    ...{ text: one.question, header: one.header ?? undefined },
    ...{ options: one.options.map(optionOf), multiple: !!one.multiSelect },
  }));
  return {
    questions: items,
    reply: (answers) =>
      answers
        ? {
            outcome: "accepted",
            answers: Object.fromEntries(
              items.map((item, index) => {
                const answer = answers[index] ?? "";
                const picked = named(item, answer)?.flatMap(
                  (at) => item.options[at]?.label ?? [],
                );
                return [item.text, picked ?? [answer]];
              }),
            ),
          }
        : { outcome: "cancelled" },
  };
}

const cursorSchema = z.looseObject({
  title: z.string().nullish(),
  questions: z
    .array(
      z.looseObject({
        id: z.string(),
        prompt: z.string(),
        options: z.array(optionSchema.extend({ id: z.string() })),
        allowMultiple: z.boolean().nullish(),
      }),
    )
    .min(1),
});
/**
 * Cursor takes only its own options back. An answer in other words reaches it
 * as the reason why none was chosen, which its model reads.
 */
function cursor(params: unknown): Asked | undefined {
  const parsed = cursorSchema.safeParse(params);
  if (!parsed.success) return undefined;
  const { title, questions } = parsed.data;
  const items = questions.map((one) => ({
    ...{ text: one.prompt, header: title ?? undefined },
    ...{ options: one.options.map(optionOf), multiple: !!one.allowMultiple },
  }));
  return {
    questions: items,
    reply: (answers) => {
      if (!answers) return { outcome: { outcome: "cancelled" } };
      const picked = items.map((item, index) =>
        named(item, answers[index] ?? ""),
      );
      if (picked.includes(undefined))
        return {
          outcome: {
            outcome: "skipped",
            reason: `The user answered in their own words. ${items
              .map(({ text }, index) => `${text} ${answers[index] ?? ""}`)
              .join(" ")}`,
          },
        };
      return {
        outcome: {
          outcome: "answered",
          answers: questions.map(({ id, options }, index) => ({
            questionId: id,
            selectedOptionIds: (picked[index] ?? []).flatMap(
              (at) => options[at]?.id ?? [],
            ),
          })),
        },
      };
    },
  };
}

/** Each as the real program sent it. See docs/agent-capabilities.md. */
const dialects: Record<string, (params: unknown) => Asked | undefined> = {
  "elicitation/create": form,
  "_x.ai/ask_user_question": grok,
  "x.ai/ask_user_question": grok,
  "cursor/ask_question": cursor,
  "_cursor/ask_question": cursor,
};
export const questionIn = (method: string, params: unknown) =>
  Object.hasOwn(dialects, method) ? dialects[method]?.(params) : undefined;

const clean = (text: string) => makeVisible(redact(text).text).trim();
/** What others are shown. Undefined when it cannot be told completely. */
export function requestOf(questions: readonly Item[]): Request | undefined {
  const parsed = interventionRequestSchema.safeParse({
    kind: "question",
    questions: questions.map(({ text, header, options, multiple }) => {
      const title = clean(header ?? "");
      return {
        text: clean(text),
        ...(title && title.length <= MAX_HEADER && title !== clean(text)
          ? { header: title }
          : {}),
        options: options.map(({ label, description }) => {
          const more = clean(description ?? "");
          return {
            label: clean(label),
            ...(more ? { description: more } : {}),
          };
        }),
        multiple,
      };
    }),
  });
  return parsed.success && parsed.data.kind === "question"
    ? parsed.data
    : undefined;
}
/** The same answer in the agent's own words, where a label was changed. */
export const restore = (
  item: Item | undefined,
  shown: Request["questions"][number] | undefined,
  answer: string,
): string => {
  if (!item || !shown) return answer;
  const picked = named(shown, answer);
  return picked
    ? picked.map((at) => item.options[at]?.label ?? "").join(SEPARATOR)
    : answer;
};

/** What a person typed here: the number of an option, or an answer. */
export function typedAnswer(item: Item, text: string): string {
  const numbers = text.trim().split(/[\s,]+/u);
  const labels = numbers.map((one) =>
    /^\d+$/u.test(one) ? item.options[Number(one) - 1]?.label : undefined,
  );
  return labels.every((label) => label !== undefined) &&
    (item.multiple || labels.length === 1)
    ? labels.join(SEPARATOR)
    : text.trim();
}
