import { useCallback, useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { eventWords, exactly, sessionName } from "@matka/client";
import { nativeColors as colors } from "@matka/design-tokens";
import type { ActivityEntry } from "@matka/protocol";
import { useAccount } from "../lib/account";
import { useScreenResource } from "../lib/live";
import { Button, Muted, Problem } from "../ui";
import { Loading } from "../ui/Mark";

const PAGE = 50;
const MAX_PAGES = 4;

/** What the shared sessions of one machine did, newest first. */
export function ActivityScreen({ deviceId }: { deviceId: string }) {
  const { api } = useAccount();
  const [pages, setPages] = useState(1);
  const { data, error, refresh } = useScreenResource(
    useCallback(
      async (options: { signal: AbortSignal }) => {
        const items: ActivityEntry[] = [];
        let cursor: string | undefined;
        for (let page = 0; page < pages; page++) {
          const next = await api.sessions.activity.query(
            { deviceId, cursor, limit: PAGE },
            options,
          );
          items.push(...next.items);
          cursor = next.nextCursor ?? undefined;
          if (!cursor) break;
        }
        return { items, more: Boolean(cursor) };
      },
      [api, deviceId, pages],
    ),
    ({ type }) => type === "session",
  );
  return (
    <FlatList
      data={data?.items ?? []}
      keyExtractor={({ id }) => id}
      renderItem={({ item }) => <Entry item={item} />}
      refreshControl={
        <RefreshControl
          refreshing={false}
          tintColor={colors.foreground}
          onRefresh={() => void refresh()}
        />
      }
      ListHeaderComponent={
        <View className="gap-3 border-b border-border p-4">
          <Muted>
            Events of its shared sessions, newest first. Matka receives what
            happened, not what was said.
          </Muted>
          <Problem text={error} retry={refresh} />
          {!data && !error ? <Loading>Loading events…</Loading> : null}
          {data?.items.length === 0 ? (
            <Text className="text-body text-foreground">
              No events yet. They appear once a session is shared.
            </Text>
          ) : null}
        </View>
      }
      ListFooterComponent={
        data?.more ? (
          <View className="p-4">
            {pages < MAX_PAGES ? (
              <Button
                title="Show older events"
                onPress={() => {
                  setPages((old) => old + 1);
                }}
              />
            ) : (
              <Muted>Older events are on the page of each session.</Muted>
            )}
          </View>
        ) : undefined
      }
    />
  );
}

function Entry({ item }: { item: ActivityEntry }) {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      className="min-h-12 border-b border-border px-4 py-3 active:bg-hover"
      onPress={() => {
        router.push(`/sessions/${item.sessionId}`);
      }}
    >
      <Text className="text-body text-foreground">
        {item.event ? eventWords(item.event) : "Unreadable event"}
      </Text>
      <Muted>
        {sessionName(item)}, {exactly(item.receivedAt)}
      </Muted>
    </Pressable>
  );
}
