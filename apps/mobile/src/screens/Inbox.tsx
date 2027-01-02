import { memo } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { requestTitle, sessionName, timeLeft } from "@matka/client";
import { nativeColors as colors } from "@matka/design-tokens";
import type { InterventionView } from "@matka/protocol";
import { sortQuestions, useAccount } from "../lib/account";
import { useTimeLeft } from "../lib/time-left";
import {
  Announce,
  Badge,
  Heading,
  Muted,
  mono,
  NothingYet,
  Problem,
} from "../ui";
import { Loading } from "../ui/Mark";

const summary = ({ request }: InterventionView) =>
  request.kind === "permission"
    ? request.detail
    : request.kind === "question"
      ? request.questions[0]?.text
      : undefined;

export const QuestionRow = memo(function QuestionRow({
  item,
  showSession = true,
}: {
  item: InterventionView;
  showSession?: boolean;
}) {
  const router = useRouter();
  const left = useTimeLeft(item);
  const text = summary(item);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Opens it to answer"
      className={`mx-4 mb-3 min-h-12 gap-2 rounded-panel border bg-card p-4 active:bg-hover focus:bg-hover ${item.request.kind === "reply" ? "border-border" : "border-ask"}`}
      onPress={() => {
        router.push(`/questions/${item.id}`);
      }}
    >
      <Text className="text-body font-semibold text-foreground">
        {requestTitle(item.request)}
      </Text>
      {text ? (
        <Text
          numberOfLines={2}
          className={`text-body text-foreground ${item.request.kind === "permission" ? "rounded-control bg-well p-3" : ""}`}
          style={
            item.request.kind === "permission"
              ? { fontFamily: mono }
              : undefined
          }
        >
          {text}
        </Text>
      ) : null}
      {showSession ? (
        <Muted>
          {sessionName(item)} on {item.machine.name}
        </Muted>
      ) : null}
      <Badge tone={item.request.kind === "reply" ? "rest" : "ask"}>
        {timeLeft(left)}
      </Badge>
    </Pressable>
  );
});

/** Questions that wait for a person, oldest first. */
export function Inbox() {
  const { data, error, readAt, refresh } = useAccount().questions;
  const { blocking, idle } = sortQuestions(data?.items ?? []);
  const count = blocking.length;
  return (
    <FlatList
      data={blocking}
      keyExtractor={({ id }) => id}
      renderItem={({ item }) => <QuestionRow item={item} />}
      refreshControl={
        <RefreshControl
          refreshing={false}
          tintColor={colors.foreground}
          onRefresh={() => void refresh()}
        />
      }
      ListHeaderComponent={
        <View className="gap-3 p-4">
          <Announce
            text={
              data
                ? count
                  ? `${String(count)} ${count === 1 ? "question is" : "questions are"} waiting for you.`
                  : "Nothing is waiting for you."
                : ""
            }
          />
          <Problem
            text={
              error && readAt
                ? `${error} What is shown may be outdated.`
                : error
            }
            retry={refresh}
          />
          {!data && !error ? <Loading>Loading questions…</Loading> : null}
          {data && !count ? (
            <NothingYet title="All quiet">
              <Muted className="text-center">
                Questions appear here for sessions with remote answers turned
                on. Matka does not send notifications yet, so open the app to
                see them.
              </Muted>
            </NothingYet>
          ) : null}
        </View>
      }
      ListFooterComponent={
        idle.length ? (
          <View className="mt-6">
            <View className="gap-1 px-4 pb-3">
              <Heading>Idle sessions</Heading>
              <Muted>These can take a message. Nothing is blocked.</Muted>
            </View>
            {idle.map((item) => (
              <QuestionRow key={item.id} item={item} />
            ))}
          </View>
        ) : undefined
      }
    />
  );
}
