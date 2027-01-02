import { memo, useEffect, useRef, useState } from "react";
import { FlatList, Text, View } from "react-native";
import { useIsFocused } from "expo-router";
import { deadline, problem } from "@matka/client";
import { Output, type OutputLine } from "@matka/client/terminal";
import { useAccount } from "../lib/account";
import { advice } from "../lib/api";
import { useLive } from "../lib/live";
import { Announce, Button, mono, Muted } from "../ui";
import { Field } from "../ui/Field";

/** What a managed run printed, for reading only. Nothing here reaches it. */
export function OutputScreen({ id }: { id: string }) {
  const { api } = useAccount();
  const { connection, awake } = useLive();
  const focused = useIsFocused();
  const [output, setOutput] = useState<Output>();
  const [, redraw] = useState(0);
  const [paused, setPaused] = useState(false);
  const [gone, setGone] = useState(false);
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const cursor = useRef<string>(undefined);
  const list = useRef<FlatList<OutputLine>>(null);
  const atEnd = useRef(true);
  /** The height of everything, and how far down the screen reaches. */
  const height = useRef(0);
  const reached = useRef(0);
  const again = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    let closed = false;
    const made = new Output(() => {
      if (!closed) redraw((frame) => frame + 1);
    });
    cursor.current = undefined;
    setOutput(made);
    return () => {
      closed = true;
      made.dispose();
    };
  }, [id]);
  // The new height is known here before Android has it, which then stops at the
  // old end. So this goes on until the end was really reached.
  const toEnd = (tries = 10) => {
    clearTimeout(again.current);
    if (!atEnd.current) return;
    list.current?.scrollToEnd({ animated: false });
    again.current = setTimeout(() => {
      if (tries && reached.current < height.current - 1) toEnd(tries - 1);
    }, 50);
  };
  useEffect(
    () => () => {
      clearTimeout(again.current);
    },
    [],
  );
  // Out of sight or paused nothing is sent. Going on starts where it stopped.
  const following = awake && focused && !paused;
  useEffect(() => {
    if (!connection || !output || !following) return;
    return connection.watch(
      id,
      {
        onPage: (page) => {
          cursor.current = page.cursor;
          void output.add(page);
        },
        onEnd: () => {
          setGone(true);
        },
      },
      cursor.current,
    );
  }, [connection, output, following, id]);

  const stream = output?.streams().at(-1);
  const wanted = filter.trim().toLowerCase();
  const lines = (stream?.lines ?? []).filter(
    ({ text }) => !wanted || text.toLowerCase().includes(wanted),
  );
  const first = output?.first;
  const earlier = async () => {
    if (!output || !first) return;
    setBusy(true);
    setError("");
    try {
      await output.prepend(
        await api.sessions.terminal.query(
          { sessionId: id, before: first, limit: 8 },
          deadline(),
        ),
      );
    } catch (cause) {
      setError(problem(cause, advice));
    } finally {
      setBusy(false);
    }
  };
  const state = gone
    ? "This output cannot be shown."
    : !output?.known
      ? "Loading output…"
      : !stream
        ? output.collecting
          ? "Nothing was sent yet. In your own terminal on that machine, run “matka-cli logs <run> keep” and then “matka-cli logs <run> upload”. “matka-cli sessions” shows the run."
          : "Your account does not accept terminal output. You can allow it on the session's page in the web dashboard."
        : paused
          ? "Paused. New output is not shown."
          : stream.ended
            ? "The program ended."
            : "Following.";
  return (
    <FlatList
      ref={list}
      testID="output"
      data={lines}
      keyExtractor={({ key }) => `${stream?.id ?? ""} ${String(key)}`}
      renderItem={({ item }) => <Line line={item} />}
      initialNumToRender={60}
      onScroll={({ nativeEvent }) => {
        const { contentSize, contentOffset, layoutMeasurement } = nativeEvent;
        reached.current = contentOffset.y + layoutMeasurement.height;
        atEnd.current = contentSize.height - reached.current < 60;
      }}
      // Stays at the end while the person is there, and nowhere else.
      onContentSizeChange={(_width, now) => {
        height.current = now;
        if (following && lines.length) toEnd();
      }}
      ListHeaderComponent={
        <View className="gap-3 border-b border-border p-4">
          {stream ? (
            <>
              <Muted>
                A cleaned copy for reading. Secrets are hidden as far as Matka
                recognizes them.
              </Muted>
              <Field
                label="Show only lines with"
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={100}
                value={filter}
                onChangeText={setFilter}
              />
              {first ? (
                <Button
                  title="Show earlier output"
                  busy={busy}
                  onPress={() => void earlier()}
                />
              ) : null}
            </>
          ) : null}
          <Announce urgent text={error} />
        </View>
      }
      ListFooterComponent={
        <View className="gap-3 border-t border-border p-4">
          <Announce
            text={
              wanted
                ? `${state} ${String(lines.length)} matching lines.`
                : state
            }
          />
          {stream ? (
            <Button
              title={paused ? "Follow" : "Pause"}
              onPress={() => {
                setPaused(!paused);
              }}
            />
          ) : null}
        </View>
      }
    />
  );
}

const Line = memo(function Line({ line }: { line: OutputLine }) {
  return (
    <Text
      selectable
      className="px-4 text-caption text-foreground"
      style={{ fontFamily: mono }}
    >
      {line.spans.map((span, index) => (
        <Text
          key={index}
          style={{
            ...(span.color ? { color: span.color } : {}),
            ...(span.background ? { backgroundColor: span.background } : {}),
            ...(span.bold ? { fontWeight: "bold" } : {}),
            ...(span.dim ? { opacity: 0.75 } : {}),
            ...(span.italic ? { fontStyle: "italic" } : {}),
            ...(span.underline ? { textDecorationLine: "underline" } : {}),
          }}
        >
          {span.text}
        </Text>
      ))}
    </Text>
  );
});
