import { useCallback, useState } from "react";
import { FlatList, RefreshControl, Text, View } from "react-native";
import {
  clientNames,
  connectionStates,
  deadline,
  moment,
  problem,
  scopeWords,
} from "@matka/client";
import { nativeColors as colors } from "@matka/design-tokens";
import type { ConnectionView } from "@matka/protocol";
import { useAccount } from "../lib/account";
import { advice } from "../lib/api";
import { useScreenResource } from "../lib/live";
import {
  Announce,
  Badge,
  Button,
  Card,
  Muted,
  NothingYet,
  Problem,
} from "../ui";
import { Loading } from "../ui/Mark";

/** Agents that use Matka through MCP. They are connected on the website. */
export function Connections() {
  const { api } = useAccount();
  const { data, error, refresh } = useScreenResource(
    useCallback(
      (options: { signal: AbortSignal }) =>
        api.connections.list.query(undefined, options),
      [api],
    ),
    // Nothing tells about connections, so coming back reads them again.
    () => false,
  );
  return (
    <FlatList
      data={data?.items ?? []}
      keyExtractor={({ id }) => id}
      renderItem={({ item }) => (
        <Connection connection={item} reload={refresh} />
      )}
      refreshControl={
        <RefreshControl
          refreshing={false}
          tintColor={colors.foreground}
          onRefresh={() => void refresh()}
        />
      }
      ListHeaderComponent={
        <View className="gap-3 p-4">
          <Muted>
            Each one signed in as you and can be revoked by itself. To connect
            another one, open Connected agents on the website.
          </Muted>
          <Problem text={error} retry={refresh} />
          {!data && !error ? (
            <Loading>Loading connected agents…</Loading>
          ) : null}
          {data && !data.items.length ? (
            <NothingYet
              title={
                data.resource
                  ? "No agent is connected"
                  : "This server does not offer MCP"
              }
            />
          ) : null}
        </View>
      }
    />
  );
}

function Connection({
  connection,
  reload,
}: {
  connection: ConnectionView;
  reload: () => Promise<void>;
}) {
  const { api } = useAccount();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { id, name, state, clientKind, lastUsedAt, expiresAt, revokedAt } =
    connection;
  const active = state === "active";
  const words = scopeWords(connection.scopes);
  async function revoke() {
    setBusy(true);
    setError("");
    try {
      await api.connections.revoke.mutate({ connectionId: id }, deadline());
      setConfirming(false);
    } catch (cause) {
      setError(problem(cause, advice));
    } finally {
      setBusy(false);
      await reload();
    }
  }
  return (
    <Card className="mx-4 mb-3 gap-3">
      <View accessible className="gap-2">
        <Text className="font-display text-heading text-foreground">
          {name}
        </Text>
        <Badge tone={active ? "reply" : "rest"}>
          {connectionStates[state]}
        </Badge>
        <Muted>
          {clientNames[clientKind]}.{" "}
          {lastUsedAt ? `Last used ${moment(lastUsedAt)}` : "Never used"}.{" "}
          {active
            ? `Ends ${moment(expiresAt)}`
            : `Ended ${moment(revokedAt ?? expiresAt)}`}
          .
        </Muted>
      </View>
      {active ? (
        <>
          <Button
            title={open ? "Hide what it may do" : "What it may do"}
            accessibilityState={{ expanded: open }}
            className="self-start"
            onPress={() => {
              setOpen((old) => !old);
            }}
          />
          {open ? (
            <View className="gap-1">
              {(words.length
                ? words
                : ["See nothing but its own connection"]
              ).map((word) => (
                <Muted key={word}>• {word}</Muted>
              ))}
            </View>
          ) : null}
          {confirming ? (
            <View className="gap-3">
              <Text className="text-body text-foreground">
                Revoke {name}? It loses access immediately, and messages that
                nobody read yet are withdrawn. What it did before stays done.
              </Text>
              <View className="flex-row flex-wrap gap-3">
                <Button
                  title="Keep connection"
                  busy={busy}
                  className="grow"
                  onPress={() => {
                    setConfirming(false);
                    setError("");
                  }}
                />
                <Button
                  title={busy ? "Revoking…" : "Revoke access"}
                  look="danger"
                  busy={busy}
                  className="grow"
                  onPress={() => void revoke()}
                />
              </View>
            </View>
          ) : (
            <Button
              title="Revoke"
              accessibilityLabel={`Revoke ${name}`}
              className="self-start"
              onPress={() => {
                setConfirming(true);
              }}
            />
          )}
          <Announce urgent text={error} />
        </>
      ) : null}
    </Card>
  );
}
