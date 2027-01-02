import { useCallback, useState } from "react";
import { FlatList, RefreshControl, Text, View } from "react-native";
import { useRouter } from "expo-router";
import ActivityIcon from "lucide-react-native/icons/activity";
import Plus from "lucide-react-native/icons/plus";
import { ago, deadline, moment, osName, problem } from "@matka/client";
import { nativeColors as colors } from "@matka/design-tokens";
import type { ListedDevice } from "@matka/protocol";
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
  useNow,
} from "../ui";
import { Loading } from "../ui/Mark";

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
        <View className="gap-3 p-4">
          <Muted>
            Machines paired with your account. To add one, run “matka-cli login”
            on it and approve it in the web dashboard.
          </Muted>
          <Problem text={error} retry={refresh} />
          {!data && !error ? <Loading>Loading devices…</Loading> : null}
          {data?.length === 0 ? (
            <NothingYet title="No machines are paired yet" />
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
    <Card className="mx-4 mb-3 gap-3">
      <View accessible className="gap-2">
        <Text className="font-display text-heading text-foreground">
          {device.name}
        </Text>
        <Muted>
          {osName(device.os)}, CLI {device.cliVersion}
        </Muted>
        {device.revokedAt ? null : (
          <Badge tone={device.connected ? "reply" : "rest"}>
            {device.connected ? "Connected" : "Not connected"}
          </Badge>
        )}
        <Muted>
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
      <View className="flex-row flex-wrap gap-3">
        {device.connected && !device.revokedAt ? (
          <Button
            title="New agent"
            icon={Plus}
            accessibilityLabel={`New agent on ${device.name}`}
            onPress={() => {
              router.push(`/new-agent?machine=${device.id}`);
            }}
          />
        ) : null}
        <Button
          title="Activity"
          icon={ActivityIcon}
          accessibilityLabel={`Activity of ${device.name}`}
          onPress={() => {
            router.push(`/activity/${device.id}`);
          }}
        />
        {device.revokedAt || confirming ? null : (
          <Button
            title="Revoke"
            accessibilityLabel={`Revoke ${device.name}`}
            onPress={() => {
              setConfirming(true);
            }}
          />
        )}
      </View>
      {confirming && !device.revokedAt ? (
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
              look="danger"
              busy={busy}
              className="grow"
              onPress={() => void revoke()}
            />
          </View>
          <Announce urgent text={error} />
        </View>
      ) : null}
    </Card>
  );
}
