import Link from "next/link";
import { DownloadIcon, SmartphoneIcon, TerminalIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TracingBeam } from "@/components/ui/tracing-beam";
import { androidReleases, cliReleases, type Release } from "@/lib/releases";
import { INSTALL, REPOSITORY } from "@/lib/site";
import { Commands, Copy } from "../Copy";
import { Markdown } from "../docs/Markdown";
import { Frame } from "../home/Frame";
import { QrCode } from "./QrCode";

export const revalidate = 300;
export const metadata = {
  title: "Downloads · Matka",
  description:
    "The newest Android app and command line, and every earlier version.",
};

type Android = Extract<Release, { kind: "android" }>;

const day = new Intl.DateTimeFormat("en", {
  dateStyle: "long",
  timeZone: "UTC",
});
const size = (bytes: number) => `${String(Math.round(bytes / 1e6))} MB`;
const panel =
  "flex flex-col gap-5 rounded-2xl border border-border bg-card p-6 sm:p-8";
const title = "font-display text-2xl font-semibold tracking-tight";
const quiet = "text-base leading-7 text-muted-foreground";
const textLink = "text-reply underline-offset-4 hover:underline";

function Checksum({ value }: { value: string }) {
  return (
    <p className="flex items-center gap-1 text-sm text-muted-foreground">
      <span className="shrink-0">SHA-256</span>
      <code className="truncate font-mono">{value}</code>
      <Copy text={value} name="Copy SHA-256" size="icon-sm" />
    </p>
  );
}

function AndroidPanel({
  latest,
  failed,
}: {
  latest: Android | undefined;
  failed: boolean;
}) {
  return (
    <section className={panel}>
      <div className="flex items-center gap-3">
        <SmartphoneIcon aria-hidden="true" className="size-6 text-ask" />
        <h2 className={title}>Android app</h2>
      </div>
      {latest ? (
        <>
          <p className={quiet}>
            Version {latest.version}, {size(latest.file.size)}. Scan the code
            with your phone, or download the file there.
          </p>
          <QrCode
            text={latest.file.url}
            label={`Download version ${latest.version} on your phone`}
          />
          <Button
            size="xl"
            className="w-fit"
            nativeButton={false}
            render={<a href={latest.file.url} />}
          >
            <DownloadIcon data-icon="inline-start" />
            Download for Android
          </Button>
          {latest.file.sha256 && <Checksum value={latest.file.sha256} />}
        </>
      ) : (
        <p className={quiet}>
          {failed
            ? "The list of versions could not be loaded from GitHub. "
            : "No version has been released yet. Until then, the website works on your phone. "}
          <a href={`${REPOSITORY}/releases`} className={textLink}>
            See releases on GitHub
          </a>
        </p>
      )}
      <p className="mt-auto text-sm">
        <Link href="/docs/phone" className={textLink}>
          How to install it
        </Link>
      </p>
    </section>
  );
}

function Entry({ release }: { release: Release }) {
  const android = release.kind === "android";
  return (
    <li className="border-b border-border py-8 first:pt-0 last:border-b-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h3 className="font-display text-xl font-semibold tracking-tight">
          {android ? "Android app" : "Command line"} {release.version}
        </h3>
        {!android && release.problem ? (
          <Badge variant="destructive">Broken</Badge>
        ) : (
          !android && release.latest && <Badge>Newest</Badge>
        )}
        {release.date && (
          <time
            dateTime={release.date}
            className="text-sm text-muted-foreground sm:ml-auto"
          >
            {day.format(new Date(release.date))}
          </time>
        )}
      </div>
      <div className="mt-4 flex flex-col gap-4">
        {android ? (
          <>
            <Markdown text={release.notes} />
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="lg"
                nativeButton={false}
                render={<a href={release.file.url} />}
              >
                <DownloadIcon data-icon="inline-start" />
                APK, {size(release.file.size)}
              </Button>
              <Button
                variant="ghost"
                size="lg"
                nativeButton={false}
                render={<a href={release.page} />}
              >
                View on GitHub
              </Button>
            </div>
            <details className="rounded-lg border border-border">
              <summary className="cursor-pointer px-4 py-3 text-sm font-medium">
                QR code and build details
              </summary>
              <div className="flex flex-col gap-4 px-4 pb-4">
                <QrCode
                  text={release.file.url}
                  label={`Download version ${release.version} on your phone`}
                />
                {release.commit && (
                  <p className="text-sm text-muted-foreground">
                    Built from{" "}
                    <a
                      href={`${REPOSITORY}/commit/${release.commit}`}
                      className={`font-mono ${textLink}`}
                    >
                      {release.commit.slice(0, 7)}
                    </a>
                  </p>
                )}
                {release.file.sha256 && (
                  <Checksum value={release.file.sha256} />
                )}
              </div>
            </details>
          </>
        ) : release.problem ? (
          <p className={quiet}>{release.problem}</p>
        ) : (
          <Commands text={`npm install -g matka-cli@${release.version}`} />
        )}
      </div>
    </li>
  );
}

export default async function Downloads() {
  const [android, cli] = await Promise.allSettled([
    androidReleases(),
    cliReleases(),
  ]);
  const apps = android.status === "fulfilled" ? android.value : [];
  const lines = cli.status === "fulfilled" ? cli.value : [];
  const all = [...apps, ...lines].sort((a, b) => b.date.localeCompare(a.date));
  const latest = apps
    .filter((release) => release.kind === "android")
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  return (
    <Frame>
      <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6 sm:py-20">
        <h1 className="font-display text-5xl font-bold tracking-tight sm:text-6xl">
          Downloads
        </h1>
        <p className="mt-4 max-w-[56ch] text-lg leading-8 text-muted-foreground">
          The command line goes where your agents run. The app goes on your
          phone.
        </p>
        <div className="mt-10 grid gap-4 md:grid-cols-2">
          <section className={panel}>
            <div className="flex items-center gap-3">
              <TerminalIcon aria-hidden="true" className="size-6 text-reply" />
              <h2 className={title}>Command line</h2>
            </div>
            <p className={quiet}>
              For Linux and macOS, with Node 24. The same command updates it.
            </p>
            <Commands text={INSTALL} />
            <p className="mt-auto text-sm">
              <Link href="/docs/install" className={textLink}>
                Install with your agent or by hand
              </Link>
            </p>
          </section>
          <AndroidPanel
            latest={latest}
            failed={android.status === "rejected"}
          />
        </div>

        <h2 className="mt-20 mb-8 font-display text-3xl font-semibold tracking-tight">
          Every version
        </h2>
        {all.length > 0 ? (
          <TracingBeam>
            <ul>
              {all.map((release) => (
                <Entry
                  key={`${release.kind} ${release.version}`}
                  release={release}
                />
              ))}
            </ul>
          </TracingBeam>
        ) : (
          <p className={quiet}>
            The versions could not be loaded. Try again in a few minutes.
          </p>
        )}
      </div>
    </Frame>
  );
}
