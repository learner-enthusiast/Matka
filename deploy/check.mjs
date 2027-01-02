// Asks a running Matka what a visitor would. deploy.sh runs it in the new
// image before anybody is sent there, and again through the public address.
//   node check.mjs api http://server-green:4000 | web http://web-green:3000
// Behind the proxy, a third word names the copy that has to answer.
const [part, base, copy] = process.argv.slice(2);

async function ask(path, expected) {
  const url = new URL(path, base);
  const answer = await fetch(url, {
    redirect: "manual",
    signal: AbortSignal.timeout(15_000),
  });
  if (!expected.includes(answer.status))
    throw new Error(`${url.pathname} answered ${String(answer.status)}`);
  return answer;
}

async function askCopy(path) {
  const answer = await ask(path, [200]);
  const by = answer.headers.get("x-matka-copy");
  if (copy && by !== copy) throw new Error(`${path} came from ${String(by)}`);
  return answer;
}

async function api() {
  const { status } = await (await askCopy("/health")).json();
  if (status !== "ok") throw new Error("/health is not ok");
  // Needs the routes and the sign-in check, and must refuse a stranger.
  await ask("/trpc/devices.list", [401]);
  // 404 where MCP is off.
  await ask("/mcp", [401, 404, 405]);
}

async function web() {
  const files = new Set();
  for (const path of ["/", "/docs", "/downloads", "/sign-in"]) {
    const page = await (await askCopy(path)).text();
    if (!page.includes("Matka")) throw new Error(`${path} is not Matka's page`);
    for (const [file] of page.matchAll(/\/_next\/static\/[^"'\\\s)<>]+/g))
      files.add(file);
  }
  // Behind the sign-in.
  await ask("/sessions", [307]);
  if (!files.size) throw new Error("The pages load no scripts");
  for (const file of files) await ask(file, [200]);
}

const tries = 5;
for (let attempt = 1; ; attempt++) {
  try {
    await { api, web }[part]();
    console.log(`${part} at ${base} works`);
    break;
  } catch (error) {
    console.log(`${part} at ${base}, try ${String(attempt)}: ${error.message}`);
    if (attempt === tries) process.exit(1);
    await new Promise((resolve) => setTimeout(resolve, 2_000));
  }
}
