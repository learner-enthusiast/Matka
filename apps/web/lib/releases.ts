import { z } from "zod";

const githubSchema = z.array(
  z.object({
    tag_name: z.string(),
    html_url: z.url(),
    target_commitish: z.string(),
    body: z.string().nullish(),
    draft: z.boolean(),
    published_at: z.string().nullable(),
    assets: z.array(
      z.object({
        name: z.string(),
        size: z.number(),
        digest: z.string().nullish(),
        browser_download_url: z.url(),
      }),
    ),
  }),
);
const npmSchema = z.object({
  "dist-tags": z.object({ latest: z.string() }),
  versions: z.record(
    z.string(),
    z.object({ deprecated: z.union([z.string(), z.boolean()]).optional() }),
  ),
  time: z.record(z.string(), z.string()),
});

/** One version that somebody can install. */
export type Release = {
  version: string;
  date: string;
} & (
  | {
      kind: "android";
      notes: string;
      page: string;
      /** What it was built from. */
      commit?: string;
      file: { url: string; size: number; sha256?: string };
    }
  | { kind: "cli"; latest: boolean; problem?: string }
);

/** Versions that should not be used, whether or not npm says so. */
const problems: Record<string, string> = {
  "0.1.0": "Does not start. Use a newer version.",
};

async function read(url: string) {
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(8000),
    next: { revalidate: 300 },
  });
  if (!response.ok) throw new Error(`${url}: ${String(response.status)}`);
  const body: unknown = await response.json();
  return body;
}

export async function androidReleases(): Promise<Release[]> {
  const all = githubSchema.parse(
    await read(
      "https://api.github.com/repos/learner-enthusiast/Matka/releases?per_page=100",
    ),
  );
  return all.flatMap((release) => {
    const file = release.assets.find(({ name }) => name.endsWith(".apk"));
    if (!file || release.draft || !release.published_at) return [];
    return {
      kind: "android",
      version: release.tag_name.replace(/^v/u, ""),
      date: release.published_at,
      notes: release.body ?? "",
      page: release.html_url,
      ...(/^[0-9a-f]{40}$/u.test(release.target_commitish) && {
        commit: release.target_commitish,
      }),
      file: {
        url: file.browser_download_url,
        size: file.size,
        ...(file.digest?.startsWith("sha256:") && {
          sha256: file.digest.slice("sha256:".length),
        }),
      },
    };
  });
}

export async function cliReleases(): Promise<Release[]> {
  const found = npmSchema.parse(
    await read("https://registry.npmjs.org/matka-cli"),
  );
  // Names such as 0.0.0-stage are not meant to be installed.
  const versions = Object.entries(found.versions).filter(
    ([version]) => !version.includes("-"),
  );
  return versions.map(([version, { deprecated }]) => {
    const problem =
      problems[version] ??
      (typeof deprecated === "string" && deprecated ? deprecated : undefined);
    return {
      kind: "cli",
      version,
      date: found.time[version] ?? "",
      latest: found["dist-tags"].latest === version,
      ...(problem && { problem }),
    };
  });
}
