import { memo, useCallback, useEffect, useMemo, useState } from "react";
import {
  Pressable,
  RefreshControl,
  SectionList,
  Text,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import {
  agentNames,
  ago,
  clock,
  eventWords,
  LATER_MS,
  readPages,
  sessionName,
  sessionState,
  statusWords,
  type Api,
} from "@matka/client";
import { colors } from "@matka/design-tokens";
import {
  agentKindSchema,
  sessionStatusSchema,
  type SessionSummary,
} from "@matka/protocol";
import { useAccount } from "../lib/account";
import { useScreenResource } from "../lib/live";
import {
  Announce,
  Button,
  Heading,
  Muted,
  Problem,
  Select,
  useNow,
} from "../ui";
import { Field } from "../ui/Field";

type Filters = Record<"status" | "agent" | "machine" | "search", string>;
const none: Filters = { status: "", agent: "", machine: "", search: "" };

/** Those that wait come first, however long ago they last did something. */
async function readSessions(
  api: Api,
  filters: Filters,
  pages: number,
  signal: AbortSignal,
) {
  const status = sessionStatusSchema.safeParse(filters.status).data;
  const agent = agentKindSchema.safeParse(filters.agent).data;
  const text = filters.search.trim();
  const rest = {
    ...(filters.status === "shared" ? { tracking: "active" as const } : {}),
    ...(agent ? { agent } : {}),
    ...(filters.machine ? { deviceId: filters.machine } : {}),
    ...(text ? { search: text } : {}),
  };
  const [first, all] = await Promise.all([
    status
      ? { items: [] }
      : api.sessions.list.query(
          {
            ...rest,
            ...{ status: ["waiting_for_input"], tracking: "active", limit: 50 },
          },
          { signal },
        ),
    readPages(pages, (cursor) =>
      api.sessions.list.query(
        { ...rest, cursor, ...(status ? { status: [status] } : {}) },
        { signal },
      ),
    ),
  ]);
  const waiting = new Set(first.items.map(({ id }) => id));
  return {
    waiting: first.items,
    others: all.items.filter(({ id }) => !waiting.has(id)),
    more: all.more,
  };
}

export function Sessions() {
  const { api } = useAccount();
  const [filters, setFilters] = useState(none);
  const [search, setSearch] = useState("");
  const [pages, setPages] = useState(1);
  const change = useCallback((next: Partial<Filters>) => {
    setPages(1);
    setFilters((old) => ({ ...old, ...next }));
  }, []);
  useEffect(() => {
    if (search === filters.search) return;
    const timer = setTimeout(() => {
      change({ search });
    }, 300);
    return () => {
      clearTimeout(timer);
    };
  }, [search, filters.search, change]);
  const { data, error, readAt, refresh } = useScreenResource(
    useCallback(
      ({ signal }: { signal: AbortSignal }) =>
        readSessions(api, filters, pages, signal),
      [api, filters, pages],
    ),
    ({ type }) => type !== "ready",
    // More pages take more requests, and the server limits those.
    LATER_MS * pages,
  );
  const router = useRouter();
  const devices = useScreenResource(
    useCallback(
      (options: { signal: AbortSignal }) =>
        api.devices.list.query(undefined, options),
      [api],
    ),
    ({ type }) => type === "devices",
  );
  const now = useNow();
  const filtered = Object.values(filters).some(Boolean);
  const empty = data && data.waiting.length + data.others.length === 0;
  const sections = useMemo(
    () =>
      [
        { title: "Waiting for input", data: data?.waiting ?? [] },
        {
          title: data?.waiting.length ? "Other sessions" : "",
          data: data?.others ?? [],
        },
      ].filter((section) => section.data.length),
    [data],
  );
  return (
    <SectionList
      sections={sections}
      keyExtractor={({ id }) => id}
      keyboardShouldPersistTaps="handled"
      stickySectionHeadersEnabled={false}
      renderItem={({ item }) => <Row session={item} now={now} />}
      renderSectionHeader={({ section }) =>
        section.title ? (
          <View className="px-4 pb-2 pt-6">
            <Heading>{section.title}</Heading>
          </View>
        ) : null
      }
      refreshControl={
        <RefreshControl
          refreshing={false}
          tintColor={colors.foreground}
          onRefresh={() => void refresh()}
        />
      }
      ListHeaderComponent={
        <View className="gap-3 border-b border-border p-4">
          <Button
            title="New agent"
            className="self-start"
            onPress={() => {
              router.push("/new-agent");
            }}
          />
          <View className="flex-row flex-wrap gap-3">
            <Select
              label="Status"
              value={filters.status}
              onChange={(status) => {
                change({ status });
              }}
              options={[
                ["", "Any status"],
                ["shared", "Still shared"],
                ...sessionStatusSchema.options.map(
                  (status) => [status, statusWords[status]] as const,
                ),
              ]}
            />
            <Select
              label="Agent"
              value={filters.agent}
              onChange={(agent) => {
                change({ agent });
              }}
              options={[
                ["", "Any agent"],
                ...agentKindSchema.options.map(
                  (agent) => [agent, agentNames[agent]] as const,
                ),
              ]}
            />
            <Select
              label="Machine"
              value={filters.machine}
              onChange={(machine) => {
                change({ machine });
              }}
              options={[
                ["", "Any machine"],
                ...(devices.data ?? []).map(
                  ({ id, name }) => [id, name] as const,
                ),
              ]}
            />
          </View>
          <Field
            label="Search"
            placeholder="Machine or session ID"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            maxLength={100}
            value={search}
            onChangeText={setSearch}
          />
          <Problem
            text={
              error && data && readAt
                ? `${error} Shown as of ${clock(readAt)}.`
                : error
            }
            retry={refresh}
          />
          {!data && !error ? <Muted>Loading sessions…</Muted> : null}
          <Announce
            text={empty && filtered ? "No session matches these filters." : ""}
          />
          {empty && filtered ? (
            <Button
              title="Clear filters"
              className="self-start"
              onPress={() => {
                setSearch("");
                change(none);
              }}
            />
          ) : null}
          {empty && !filtered ? <NoSessions /> : null}
        </View>
      }
      ListFooterComponent={
        data?.more ? (
          <Button
            title="Show more"
            className="m-4"
            onPress={() => {
              setPages((old) => old + 1);
            }}
          />
        ) : undefined
      }
    />
  );
}

const Row = memo(function Row({
  session,
  now,
}: {
  session: SessionSummary;
  now: number;
}) {
  const router = useRouter();
  const { waiting, lastEvent, lastEventAt } = session;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Opens the session"
      className="min-h-12 gap-1 border-b border-border p-4 active:bg-hover focus:bg-hover"
      onPress={() => {
        router.push(`/sessions/${session.id}`);
      }}
    >
      <Text className="text-body font-medium text-foreground">
        {sessionName(session)} on {session.machine.name}
      </Text>
      <Text className="text-body text-foreground">
        {sessionState(session)}
        {waiting > 0
          ? `. ${String(waiting)} ${waiting === 1 ? "question needs" : "questions need"} your answer`
          : ""}
      </Text>
      <Muted>
        {lastEvent ? `${eventWords(lastEvent)}, ` : "Last heard of "}
        {ago(lastEventAt, now)}
      </Muted>
    </Pressable>
  );
});

const NoSessions = () => (
  <View className="gap-2">
    <Text className="text-body font-medium text-foreground">
      No sessions are shared yet
    </Text>
    <Muted>
      On your computer, pair it with “matka-cli login”, run “matka-cli setup”
      once and keep “matka-cli daemon” open.
    </Muted>
    <Muted>
      Then use “matka-cli track” and “matka-cli share” for a session, and
      “matka-cli remote” to answer it from here.
    </Muted>
  </View>
);
