import { useCallback, useState } from "react";
import { FlatList, RefreshControl, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { ago, deadline, moment, osName, problem } from "@matka/client";
import { colors } from "@matka/design-tokens";
import type { ListedDevice } from "@matka/protocol";
import { useAccount } from "../lib/account";
import { advice } from "../lib/api";
import { useScreenResource } from "../lib/live";
import { Announce, Button, Muted, Problem, useNow } from "../ui";

export function Devices() {
  const { api } = useAccount();
  const { data, error, refresh } = useScreenResource(
    useCallback(
      (options: { signal: AbortSignal }) =>
        api.devices.list.query(undefined, options),
      [api],
    ),
    // A machine that sends events was also seen.
    ({ type }) => type === "devices" || type === "session",
  );
  const now = useNow();
  return (
    <FlatList
      data={data ?? []}
      keyExtractor={({ id }) => id}
      renderItem={({ item }) => (
        <Device device={item} now={now} reload={refresh} />
      )}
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
            Machines paired with your account. To add one, run “matka-cli login”
            on it and approve it in the web dashboard.
          </Muted>
          <Problem text={error} retry={refresh} />
          {!data && !error ? <Muted>Loading devices…</Muted> : null}
          {data?.length === 0 ? (
            <Text className="text-body text-foreground">
              No machines are paired yet.
            </Text>
          ) : null}
        </View>
      }
    />
  );
}

function Device({
  device,
  now,
  reload,
}: {
  device: ListedDevice;
  now: number;
  reload: () => Promise<void>;
}) {
  const { api } = useAccount();
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function revoke() {
    setBusy(true);
    setError("");
    try {
      await api.devices.revoke.mutate({ deviceId: device.id }, deadline());
      setConfirming(false);
      await reload();
    } catch (cause) {
      setError(problem(cause, advice));
    } finally {
      setBusy(false);
    }
  }
  return (
    <View className="gap-3 border-b border-border p-4">
      <View accessible className="gap-1">
        <Text className="text-body font-medium text-foreground">
          {device.name}
        </Text>
        <Muted>
          {osName(device.os)}, CLI {device.cliVersion}
        </Muted>
        <Muted>
          {device.revokedAt
            ? ""
            : device.connected
              ? "Connected. "
              : "Not connected. "}
          {device.lastSeenAt
            ? `Last seen ${ago(device.lastSeenAt, now)}`
            : "Not seen yet"}
        </Muted>
        {device.revokedAt ? (
          <Text className="text-body text-foreground">
            Access revoked {moment(device.revokedAt)}
          </Text>
        ) : null}
      </View>
      {device.connected && !device.revokedAt ? (
        <Button
          title="New agent"
          accessibilityLabel={`New agent on ${device.name}`}
          className="self-start"
          onPress={() => {
            router.push(`/new-agent?machine=${device.id}`);
          }}
        />
      ) : null}
      <Button
        title="Activity"
        accessibilityLabel={`Activity of ${device.name}`}
        className="self-start"
        onPress={() => {
          router.push(`/activity/${device.id}`);
        }}
      />
      {device.revokedAt ? null : confirming ? (
        <View className="gap-3">
          <Text className="text-body text-foreground">
            Revoke {device.name}? It loses access immediately and must be paired
            again. Its history is kept.
          </Text>
          <View className="flex-row flex-wrap gap-3">
            <Button
              title="Keep device"
              busy={busy}
              className="grow"
              onPress={() => {
                setConfirming(false);
                setError("");
              }}
            />
            <Button
              title={busy ? "Revoking…" : "Revoke access"}
              look="primary"
              busy={busy}
              className="grow"
              onPress={() => void revoke()}
            />
          </View>
          <Announce urgent text={error} />
        </View>
      ) : (
        <Button
          title="Revoke"
          accessibilityLabel={`Revoke ${device.name}`}
          className="self-start"
          onPress={() => {
            setConfirming(true);
          }}
        />
      )}
    </View>
  );
}
