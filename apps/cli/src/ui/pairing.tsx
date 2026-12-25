import { Box, Text } from "ink";
import { useEffect, useState } from "react";
import type { Pairing } from "../auth/service.ts";

const phases: Record<Pairing["phase"], string> = {
  waiting: "Waiting for approval",
  retrying: "Server unreachable, retrying",
  verifying: "Approved, verifying access",
};

export function PairingPanel({ pairing }: { pairing: Pairing }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, []);
  const left = Math.max(0, Math.ceil((pairing.deadline - now) / 1000));
  const clock =
    String(Math.floor(left / 60)) + ":" + String(left % 60).padStart(2, "0");
  return (
    <Box flexDirection="column">
      <Text bold>Pair this machine</Text>
      <Text>1. Open {pairing.verificationUri}</Text>
      <Text>
        2. Enter{" "}
        <Text bold inverse>
          {" "}
          {pairing.userCode}{" "}
        </Text>
      </Text>
      <Text>3. Check the machine details and approve</Text>
      <Text dimColor>
        {phases[pairing.phase]}
        {pairing.phase !== "verifying" && ` · code expires in ${clock}`}
      </Text>
    </Box>
  );
}
