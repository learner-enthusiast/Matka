import { useCallback, useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import {
  agentNames,
  agentProblem,
  BY_ID,
  exactly,
  keptChoices,
  keptHelp,
  launchWords,
  readKept,
} from "@matka/client";
import { nativeColors as colors } from "@matka/design-tokens";
import type { LaunchTarget } from "@matka/protocol";
import { useAccount } from "../lib/account";
import { useScreenResource } from "../lib/live";
import { Announce, Button, Heading, Muted, Problem, Select } from "../ui";
import { Field } from "../ui/Field";
import { Choices, Receipt, useChoices, useLaunch } from "./Launch";

/**
 * Starts an agent on a machine whose owner allowed it there, or goes on with
 * an earlier conversation. `machine` is the one that the person came from.
 */
export function NewAgent({ machine = "" }: { machine?: string }) {
  const { api } = useAccount();
  const { data, error, refresh } = useScreenResource(
    useCallback(
      (options: { signal: AbortSignal }) =>
        api.launches.targets.query(undefined, options),
      [api],
    ),
    ({ type }) => type === "devices",
  );
  const [request, setRequest] = useState("");
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerClassName="gap-6 p-4"
      refreshControl={
        <RefreshControl
          refreshing={false}
          tintColor={colors.foreground}
          onRefresh={() => void refresh()}
        />
      }
    >
      {request ? (
        <View className="gap-3">
          <Receipt key={request} id={request} />
          <Button
            title="Start another"
            className="self-start"
            onPress={() => {
              setRequest("");
            }}
          />
        </View>
      ) : (
        <>
          <Problem text={error} retry={refresh} />
          {!data && !error ? <Muted>Looking for machines…</Muted> : null}
          {data && !data.items.length ? <NoMachine /> : null}
          {data?.items.length ? (
            <Form asked={machine} targets={data.items} onSent={setRequest} />
          ) : null}
        </>
      )}
      <Recent except={request} />
    </ScrollView>
  );
}

const NoMachine = () => (
  <View className="gap-2">
    <Heading>No connected machine allows starting agents</Heading>
    <Muted>
      On the machine, run “matka-cli launch allow --folder ~/your-project”. It
      explains what that means and asks first. A machine that sleeps or is
      offline is not listed.
    </Muted>
  </View>
);

function Form({
  asked,
  targets,
  onSent,
}: {
  asked: string;
  targets: LaunchTarget[];
  onSent: (id: string) => void;
}) {
  const [kind, setKind] = useState("start");
  const [picked, setPicked] = useState("");
  const [native, setNative] = useState("");
  const [wrongId, setWrongId] = useState("");
  const [machineId, setMachine] = useState(asked);
  const [projectId, setProject] = useState("");
  const [agentKind, setAgent] = useState("");
  const { busy, note, send } = useLaunch();
  // What was chosen may be gone, since machines and folders come and go.
  const target =
    targets.find(({ machine }) => machine.id === machineId) ?? targets[0];
  const offer = target?.offer;
  const project =
    offer?.projects.find(({ id }) => id === projectId) ?? offer?.projects[0];
  const agent =
    offer?.agents.find((one) => one.agent === agentKind) ??
    offer?.agents.find(({ state }) => state === "ready") ??
    offer?.agents[0];
  const isStart = kind === "start";
  const choices = useChoices(agent, isStart);
  if (!target || !offer || !agent || !project) return <NoMachine />;
  const kept = keptChoices(offer, agent.agent);
  const isListed = kept?.some(([id]) => id === picked);
  const why =
    agentProblem(agent) ||
    (offer.running.length >= offer.limit
      ? "As many agents run there as the machine allows."
      : "");
  const name = agentNames[agent.agent];
  const submit = async () => {
    const one = isStart ? undefined : readKept(kept, picked, native);
    setWrongId(one && "problem" in one ? one.problem : "");
    const chosen = choices.read();
    if (!chosen || (one && "problem" in one)) return;
    const wanted = { ...chosen, agent: agent.agent, policy: offer.policy };
    const receipt = await send(
      target.machine.id,
      one
        ? { type: "resume_native", agentSessionId: one.id, ...wanted }
        : { type: "start", projectId: project.id, ...wanted },
    );
    if (receipt) onSent(receipt);
  };
  return (
    <View className="gap-3">
      {asked && !targets.some(({ machine }) => machine.id === asked) ? (
        <Text className="text-body text-foreground">
          The machine that you came from does not allow starting agents, or is
          not connected. Choose another one here.
        </Text>
      ) : null}
      <Select
        label="What to do"
        value={kind}
        options={[
          ["start", "Start a new session"],
          ["resume", "Go on with an earlier one"],
        ]}
        onChange={setKind}
      />
      <Select
        label="Machine"
        value={target.machine.id}
        options={targets.map(({ machine }) => [machine.id, machine.name])}
        onChange={setMachine}
      />
      <Select
        label="Agent"
        value={agent.agent}
        options={offer.agents.map((one) => [
          one.agent,
          agentNames[one.agent] + (one.state === "ready" ? "" : " (not ready)"),
        ])}
        onChange={setAgent}
      />
      {isStart ? (
        <Select
          label="Folder"
          value={project.id}
          options={offer.projects.map(({ id, name: folder }) => [id, folder])}
          onChange={setProject}
        />
      ) : (
        <>
          {kept ? (
            <Select
              label="Earlier session"
              value={isListed ? picked : ""}
              options={kept}
              onChange={setPicked}
            />
          ) : null}
          {!kept || picked === BY_ID ? (
            <Field
              label="Session ID"
              error={wrongId}
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={200}
              value={native}
              onChangeText={setNative}
            />
          ) : (
            <Announce urgent text={wrongId} />
          )}
          <Muted>
            {keptHelp(offer, kept)} It opens the same conversation, in its own
            folder, which has to be allowed. If Matka did not follow it before,
            only what happens from now on is shown.
          </Muted>
        </>
      )}
      <Choices agent={agent} choices={choices} />
      <Muted>
        {name} runs on {target.machine.name}
        {isStart ? ` in ${project.name}` : ""} as the owner of that machine,
        with its own settings and permissions, and may cost what it costs there.{" "}
        {offer.answers
          ? "Its questions can be answered here where the agent supports that."
          : "Its permission requests can only be answered on the machine."}
      </Muted>
      <Button
        title={busy ? "Sending…" : isStart ? `Start ${name}` : `Resume ${name}`}
        look="primary"
        busy={busy || why !== ""}
        onPress={() => void submit()}
      />
      <Announce urgent text={note || why} />
    </View>
  );
}

function Recent({ except }: { except: string }) {
  const { api } = useAccount();
  const { data } = useScreenResource(
    useCallback(
      (options: { signal: AbortSignal }) =>
        api.launches.list.query({ limit: 10 }, options),
      [api],
    ),
    ({ type }) => type === "launch",
  );
  const items = data?.items.filter(({ id }) => id !== except) ?? [];
  if (!items.length) return null;
  return (
    <View className="gap-3">
      <Heading>Recent requests</Heading>
      {items.map((launch) => (
        <View key={launch.id} accessible>
          <Text className="text-body text-foreground">
            {{ start: "Start", resume: "Resume", stop: "Stop" }[launch.kind]}{" "}
            {agentNames[launch.agent]} on {launch.machine.name}
          </Text>
          <Muted>
            {launchWords(launch)} {exactly(launch.createdAt)}
          </Muted>
        </View>
      ))}
    </View>
  );
}
