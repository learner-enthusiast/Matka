import { memo, useCallback, useState, type ReactNode } from "react";
import { FlatList, RefreshControl, Text, View } from "react-native";
import {
  agentNames,
  ago,
  clock,
  eventWords,
  exactly,
  machineWords,
  moment,
  requestTitle,
  sessionName,
  sessionState,
  stateWords,
} from "@matka/client";
import { useRouter } from "expo-router";
import { nativeColors as colors } from "@matka/design-tokens";
import {
  answersWhenHosted,
  remoteSupport,
  type InterventionView,
  type SessionSummary,
  type TimelineEvent,
} from "@matka/protocol";
import { sortQuestions, useAccount } from "../lib/account";
import { useScreenResource } from "../lib/live";
import { Timeline } from "../lib/timeline";
import { Button, Heading, Muted, Problem, useNow } from "../ui";
import { Loading } from "../ui/Mark";
import { QuestionRow } from "./Inbox";
import { LaunchControls } from "./Launch";
import { Steer } from "./Steer";
import { Subagents } from "./Subagents";

export function SessionScreen({ id }: { id: string }) {
  const { api } = useAccount();
  const router = useRouter();
  const session = useScreenResource(
    useCallback(
      (options: { signal: AbortSignal }) =>
        api.sessions.get.query({ sessionId: id }, options),
      [api, id],
    ),
    (signal) =>
      signal.type === "devices" ||
      ("sessionId" in signal && signal.sessionId === id),
  );
  const [timeline] = useState(() => new Timeline());
  const read = useCallback(
    (options?: { signal: AbortSignal }) => (cursor: string | undefined) =>
      api.sessions.events.query({ sessionId: id, cursor, limit: 50 }, options),
    [api, id],
  );
  const events = useScreenResource(
    useCallback(
      async (options: { signal: AbortSignal }) => {
        await timeline.readNew(read(options));
        return timeline.items;
      },
      [timeline, read],
    ),
    (signal) => signal.type === "session" && signal.sessionId === id,
  );
  const [older, setOlder] = useState<"" | "reading" | "failed">("");
  const readOlder = () => {
    if (older === "reading" || !timeline.more) return;
    setOlder("reading");
    timeline.readOlder(read({ signal: AbortSignal.timeout(10_000) })).then(
      () => {
        setOlder("");
      },
      () => {
        setOlder("failed");
      },
    );
  };
  const { data, error, readAt } = session;
  const refresh = async () => {
    await Promise.all([session.refresh(), events.refresh()]);
  };
  return (
    <FlatList
      data={data ? timeline.items : []}
      extraData={[events.data, older]}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => <Event item={item} />}
      onEndReachedThreshold={1}
      onEndReached={() => {
        // After a failure only on request, or it would try without end.
        if (older === "") readOlder();
      }}
      refreshControl={
        <RefreshControl
          refreshing={false}
          tintColor={colors.foreground}
          onRefresh={() => void refresh()}
        />
      }
      ListHeaderComponent={
        <View className="gap-6 border-b border-border p-4">
          <Problem
            text={
              error && data && readAt
                ? `${error} Shown as of ${clock(readAt)}.`
                : error
            }
            retry={refresh}
          />
          {!data && !error ? <Loading>Loading session…</Loading> : null}
          {data ? (
            <>
              <Facts session={data} />
              <LaunchControls session={data} />
              {data.tracking === "active" ? (
                <>
                  <Open sessionId={id} session={data} />
                  <Steer session={data} onSent={session.refresh} />
                </>
              ) : null}
              <Button
                title="Terminal output"
                className="self-start"
                onPress={() => {
                  router.push(`/output/${id}`);
                }}
              />
              <Subagents session={data} />
              <Earlier id={id} />
              <View className="gap-1">
                <Heading>Events</Heading>
                <Muted>
                  Newest first. Matka receives what happened, not what was said.
                </Muted>
                {error ? null : (
                  <Problem text={events.error} retry={events.refresh} />
                )}
                {!events.data && !events.error ? (
                  <Muted>Loading events…</Muted>
                ) : null}
              </View>
            </>
          ) : null}
        </View>
      }
      ListFooterComponent={
        data && events.data ? (
          <View className="p-4">
            {timeline.more ? (
              <Button
                title={
                  older === "reading"
                    ? "Loading older events…"
                    : older === "failed"
                      ? "Older events did not load. Try again"
                      : "Show older events"
                }
                busy={older === "reading"}
                onPress={readOlder}
              />
            ) : (
              <Muted>That is everything since sharing started.</Muted>
            )}
          </View>
        ) : undefined
      }
    />
  );
}

const Event = memo(function Event({ item }: { item: TimelineEvent }) {
  return (
    <View accessible className="border-b border-border px-4 py-3">
      <Text className="text-body text-foreground">
        {item.event ? eventWords(item.event) : "Unreadable event"}
      </Text>
      <Muted>
        {exactly(item.occurredAt)}
        {item.source === "matka" ? "" : `, from ${item.source}`}
      </Muted>
    </View>
  );
});

const Fact = ({ name, children }: { name: string; children: ReactNode }) => (
  <View accessible>
    <Muted>{name}</Muted>
    <Text selectable className="text-body text-foreground">
      {children}
    </Text>
  </View>
);
function Facts({ session }: { session: SessionSummary }) {
  const now = useNow();
  const { machine } = session;
  return (
    <View className="gap-3">
      <Text
        accessibilityRole="header"
        className="font-display text-title text-foreground"
      >
        {sessionName(session)}
      </Text>
      <Fact name="Status">{sessionState(session)}</Fact>
      <Fact name="Machine">
        {machine.name}, {machineWords(session)}
      </Fact>
      <Fact name="Last event">
        {ago(session.lastEventAt, now)}, {exactly(session.lastEventAt)}
      </Fact>
      <Fact name="Shared since">{moment(session.startedAt)}</Fact>
      <Fact name="Session ID">{session.agentSessionId}</Fact>
    </View>
  );
}

function Open({
  sessionId,
  session,
}: {
  sessionId: string;
  session: SessionSummary;
}) {
  const { data, error, refresh } = useAccount().questions;
  const { blocking, idle } = sortQuestions(
    (data?.items ?? []).filter((item) => item.sessionId === sessionId),
  );
  const open = [...blocking, ...idle];
  const [explained, setExplained] = useState(false);
  const agent = agentNames[session.agent];
  const { question, reply } = remoteSupport[session.agent];
  return (
    <View className="gap-2">
      <Heading>Needs your answer</Heading>
      <Problem text={error} retry={refresh} />
      {data && !open.length ? <Muted>Nothing is waiting for you.</Muted> : null}
      {open.length ? (
        <View className="-mx-4 mt-2">
          {open.map((item) => (
            <QuestionRow key={item.id} item={item} showSession={false} />
          ))}
        </View>
      ) : null}
      <Button
        title="What can be answered here?"
        accessibilityState={{ expanded: explained }}
        className="mt-1 self-start"
        onPress={() => {
          setExplained((old) => !old);
        }}
      />
      {explained ? (
        <View className="gap-2">
          <Muted>
            Only sessions with remote answers turned on ask here. On the
            machine, run “matka-cli remote”.
          </Muted>
          <Muted>Permission requests can be approved or denied.</Muted>
          {answersWhenHosted(session.agent) ? (
            <Muted>
              This works only in sessions that Matka started, with “matka-cli
              run” and “--answers”, or from here if the machine allows answers.
            </Muted>
          ) : null}
          <Muted>
            {question
              ? "Its questions can be answered with your own words."
              : `${agent} offers no supported way to answer its questions from outside. Answer them on the machine.`}
          </Muted>
          <Muted>
            {reply
              ? "It can be sent a message while it is idle and runs in Codex's shared local server."
              : answersWhenHosted(session.agent)
                ? "It gets a message once its turn is over, if messages are allowed."
                : `${agent} offers no supported way to wake an idle session from outside.`}
          </Muted>
        </View>
      ) : null}
    </View>
  );
}

const answerText = ({ decision }: InterventionView) =>
  decision?.kind === "permission"
    ? decision.action === "approve"
      ? "Approved. "
      : "Denied. "
    : decision
      ? "Answered. "
      : "";
const FEW = 3;
/** What became of the latest questions. */
function Earlier({ id }: { id: string }) {
  const { api } = useAccount();
  const [all, setAll] = useState(false);
  const { data, error, refresh } = useScreenResource(
    useCallback(
      (options: { signal: AbortSignal }) =>
        api.interventions.list.query(
          { scope: "all", sessionId: id, limit: 50 },
          options,
        ),
      [api, id],
    ),
    (signal) => signal.type === "intervention" && signal.sessionId === id,
  );
  // Offers to an idle session that nobody used are not worth reading.
  const past = (data?.items ?? []).filter(
    ({ state, request, decision }) =>
      state !== "waiting" && (request.kind !== "reply" || decision),
  );
  if (!past.length && !error) return null;
  return (
    <View className="gap-2">
      <Heading>Earlier questions</Heading>
      <Problem text={error} retry={refresh} />
      {(all ? past : past.slice(0, FEW)).map((item) => (
        <View key={item.id} accessible>
          <Text className="text-body text-foreground">
            {requestTitle(item.request)}
          </Text>
          <Muted>
            {answerText(item)}
            {stateWords(item.state, agentNames[item.agent], item.reason)}{" "}
            {exactly(item.createdAt)}
          </Muted>
        </View>
      ))}
      {past.length > FEW ? (
        <Button
          title={all ? "Show fewer" : `Show all ${String(past.length)}`}
          className="self-start"
          onPress={() => {
            setAll((old) => !old);
          }}
        />
      ) : null}
    </View>
  );
}
