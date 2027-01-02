import Link from "next/link";
import { cn } from "cn";
import { DownloadIcon, SmartphoneIcon, TerminalIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { androidReleases, cliReleases, type Release } from "@/lib/releases";
import { INSTALL, REPOSITORY } from "@/lib/site";
import { Commands, Copy } from "../Copy";
import { Markdown } from "../docs/Markdown";
import { Frame } from "../home/Frame";
import { muted, panel, textLink } from "../look";
import { QrCode } from "./QrCode";

export const revalidate = 300;
export const metadata = {
  title: "Downloads",
  description:
    "The newest Android app and command line, and every earlier version.",
};

type Android = Extract<Release, { kind: "android" }>;

const day = new Intl.DateTimeFormat("en", {
  dateStyle: "long",
  timeZone: "UTC",
});
const size = (bytes: number) => `${String(Math.round(bytes / 1e6))} MB`;
const title = "wide text-[1.75rem]";

function Checksum({ value }: { value: string }) {
  return (
    <p className={cn(muted, "flex w-full min-w-0 items-center gap-2")}>
      <span className="shrink-0">SHA-256</span>
      <code className="min-w-0 truncate text-sm">{value}</code>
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
    <section
      className={cn(
        panel,
        "grid min-w-0 content-start gap-x-8 gap-y-6 p-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:p-8",
      )}
    >
      <div className="flex min-w-0 flex-col items-start">
        <SmartphoneIcon aria-hidden="true" className="size-8 text-ask" />
        <h2 className={cn(title, "mt-4")}>Android app</h2>
        {latest ? (
          <>
            <p className={cn(muted, "mt-2")}>
              Version {latest.version}, {size(latest.file.size)}. Scan the code
              with your phone, or download the file there.
            </p>
            <a
              href={latest.file.url}
              className={buttonVariants({ size: "lg", className: "mt-6" })}
            >
              <DownloadIcon data-icon="inline-start" />
              Download for Android
            </a>
          </>
        ) : (
          <p className={cn(muted, "mt-2")}>
            {failed
              ? "The list of versions could not be loaded from GitHub. "
              : "No version has been released yet. Until then, the website works on your phone. "}
            <a href={`${REPOSITORY}/releases`} className={textLink}>
              See releases on GitHub
            </a>
          </p>
        )}
      </div>
      {latest && (
        <div className="sm:self-center">
          <QrCode
            text={latest.file.url}
            label={`Download version ${latest.version} on your phone`}
          />
        </div>
      )}
      <div className="col-span-full flex min-w-0 flex-col gap-3">
        {latest?.file.sha256 && <Checksum value={latest.file.sha256} />}
        <p>
          <Link href="/docs/phone" className={textLink}>
            How to install it
          </Link>
        </p>
      </div>
    </section>
  );
}

function Entry({ release }: { release: Release }) {
  const android = release.kind === "android";
  const Icon = android ? SmartphoneIcon : TerminalIcon;
  return (
    <li className="grid gap-x-10 gap-y-3 border-t border-border py-8 md:grid-cols-[11rem_minmax(0,1fr)]">
      <p className={cn(muted, "md:pt-0.5")}>
        {release.date && (
          <time dateTime={release.date}>
            {day.format(new Date(release.date))}
          </time>
        )}
      </p>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Icon aria-hidden="true" className="size-5 text-muted-foreground" />
          <h3 className="text-heading leading-7 font-bold">
            {android ? "Android app" : "Command line"} {release.version}
          </h3>
          {!android && release.problem ? (
            <Badge variant="destructive">Broken</Badge>
          ) : (
            !android && release.latest && <Badge variant="reply">Newest</Badge>
          )}
        </div>
        <div className="mt-4 flex max-w-2xl flex-col gap-4">
          {android ? (
            <>
              <Markdown text={release.notes} />
              <div className="flex flex-wrap gap-2">
                <a
                  href={release.file.url}
                  className={buttonVariants({ variant: "outline" })}
                >
                  <DownloadIcon data-icon="inline-start" />
                  APK, {size(release.file.size)}
                </a>
                <a
                  href={release.page}
                  className={buttonVariants({ variant: "ghost" })}
                >
                  View on GitHub
                </a>
              </div>
              <details className="more more-end rounded-control border border-border bg-card">
                <summary className="min-h-12 rounded-control px-4 font-medium">
                  QR code and build details
                </summary>
                <div className="flex flex-col items-start gap-4 px-4 pt-2 pb-5">
                  <QrCode
                    text={release.file.url}
                    label={`Download version ${release.version} on your phone`}
                  />
                  {release.commit && (
                    <p className={muted}>
                      Built from{" "}
                      <a
                        href={`${REPOSITORY}/commit/${release.commit}`}
                        className={cn(textLink, "font-mono text-sm")}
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
            <p className={muted}>{release.problem}</p>
          ) : (
            <Commands text={`npm install -g matka-cli@${release.version}`} />
          )}
        </div>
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
    <Frame current="/downloads">
      <div className="arrive shell py-14 sm:py-20">
        <div className="text-center">
          <h1 className="wide text-[2.5rem] sm:text-6xl">Downloads</h1>
          <p className="mx-auto mt-5 max-w-[52ch] text-lg leading-7 text-balance text-muted-foreground">
            The command line goes where your agents run. The app goes on your
            phone.
          </p>
        </div>
        <div className="mt-12 grid gap-5 lg:grid-cols-2">
          <section
            className={cn(
              panel,
              "flex min-w-0 flex-col items-start p-6 sm:p-8",
            )}
          >
            <TerminalIcon aria-hidden="true" className="size-8 text-ask" />
            <h2 className={cn(title, "mt-4")}>Command line</h2>
            <p className={cn(muted, "mt-2")}>
              For Linux and macOS, with Node 24. The same command updates it.
            </p>
            <div className="mt-6 w-full">
              <Commands text={INSTALL} />
            </div>
            <p className="mt-auto pt-6">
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

        <h2 className="wide mt-24 mb-8 text-[2rem] sm:text-4xl">
          Every version
        </h2>
        {all.length > 0 ? (
          <ul>
            {all.map((release) => (
              <Entry
                key={`${release.kind} ${release.version}`}
                release={release}
              />
            ))}
          </ul>
        ) : (
          <p className={muted}>
            The versions could not be loaded. Try again in a few minutes.
          </p>
        )}
      </div>
    </Frame>
  );
}
