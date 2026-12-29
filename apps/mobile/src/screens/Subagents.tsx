import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  coverageText,
  exactly,
  type SubagentNode,
  subagentName,
  subagentNotes,
  subagentStates,
  subagentTools,
  subagentTree,
} from "@matka/client";
import type { SessionSummary } from "@matka/protocol";
import { useAccount } from "../lib/account";
import { useScreenResource } from "../lib/live";
import { Heading, Muted, Problem } from "../ui";

/** Deeper ones stand below each other, or a narrow screen has no room. */
const MAX_INDENT = 4;

/** What the session's agent said about the agents that it started. */
export function Subagents({ session }: { session: SessionSummary }) {
  const { api } = useAccount();
  const { id } = session;
  const { data, error, refresh } = useScreenResource(
    useCallback(
      (options: { signal: AbortSignal }) =>
        api.sessions.subagents.query({ sessionId: id }, options),
      [api, id],
    ),
    (signal) => signal.type === "session" && signal.sessionId === id,
  );
  if (!data)
    return error ? (
      <View className="gap-2">
        <Heading>Subagents</Heading>
        <Problem text={error} retry={refresh} />
      </View>
    ) : null;
  const { own, loose } = subagentTree(data);
  return (
    <View className="gap-2">
      <Heading>Subagents</Heading>
      <Muted>{coverageText(session, data)}</Muted>
      {data.items.length ? (
        <Muted>
          They can only be watched here. Messages go to the session itself.
        </Muted>
      ) : data.coverage === "none" ? null : (
        <Muted>None were reported.</Muted>
      )}
      <Level nodes={own} startedBy="the session" />
      {own.length && loose.length ? (
        <Muted>Not known who started these:</Muted>
      ) : null}
      <Level nodes={loose} startedBy="" />
      {subagentNotes(data).map((note) => (
        <Muted key={note}>{note}</Muted>
      ))}
    </View>
  );
}

const Level = ({
  nodes,
  startedBy,
  depth = 0,
}: {
  nodes: SubagentNode[];
  startedBy: string;
  depth?: number;
}) =>
  nodes.map((node) => (
    <View key={node.item.id}>
      <One node={node} startedBy={startedBy} depth={depth} />
      <Level
        nodes={node.children}
        startedBy={`subagent ${String(node.number)}`}
        depth={depth + 1}
      />
    </View>
  ));

function One({
  node,
  startedBy,
  depth,
}: {
  node: SubagentNode;
  startedBy: string;
  depth: number;
}) {
  const [open, setOpen] = useState(false);
  const { item } = node;
  const { startedAt, finishedAt, starts, tools } = item;
  const name = `${subagentName(node)}, ${subagentStates[item.state].toLowerCase()}`;
  return (
    <View style={{ marginLeft: Math.min(depth, MAX_INDENT) * 16 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        // The indent alone would not be heard.
        accessibilityLabel={
          startedBy ? `${name}, started by ${startedBy}` : name
        }
        className="min-h-12 justify-center border-l border-border px-3 py-2 active:bg-hover focus:bg-hover"
        onPress={() => {
          setOpen((old) => !old);
        }}
      >
        <Text className="text-body text-foreground">{subagentName(node)}</Text>
        <Muted>{subagentStates[item.state]}</Muted>
      </Pressable>
      {open ? (
        <View className="border-l border-border px-3 pb-2">
          <Muted>
            Started: {startedAt ? exactly(startedAt) : "not reported"}
          </Muted>
          <Muted>
            Ended: {finishedAt ? exactly(finishedAt) : "not reported"}
          </Muted>
          {starts > 1 ? <Muted>Started {starts} times</Muted> : null}
          {tools.length ? <Muted>Tools: {subagentTools(item)}</Muted> : null}
          <Muted>ID: {item.id}</Muted>
        </View>
      ) : null}
    </View>
  );
}
