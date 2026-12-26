import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** An authority that exists for one test only, with certificates it signed. */
export function testAuthority() {
  const directory = mkdtempSync(join(tmpdir(), "matka-tls-"));
  const at = (name: string) => join(directory, name);
  const openssl = (...args: string[]) =>
    execFileSync("openssl", args, { cwd: directory, stdio: "pipe" });
  const key = ["-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:P-256"];
  openssl(
    ...["req", "-x509", ...key, "-nodes", "-days", "2"],
    ...["-subj", "/CN=Matka test authority"],
    ...["-keyout", "ca.key", "-out", "ca.crt"],
  );
  let n = 0;
  return {
    ca: readFileSync(at("ca.crt"), "utf8"),
    caPath: at("ca.crt"),
    /** For one name or address, such as `IP:127.0.0.1`. */
    issue(name: string, days = 1) {
      const id = `server${String(++n)}`;
      openssl(
        ...["req", ...key, "-nodes", "-subj", "/CN=server"],
        ...["-keyout", `${id}.key`, "-out", `${id}.csr`],
      );
      writeFileSync(at(`${id}.ext`), `subjectAltName=${name}\n`);
      openssl(
        ...["x509", "-req", "-in", `${id}.csr`, "-days", String(days)],
        ...["-CA", "ca.crt", "-CAkey", "ca.key", "-CAcreateserial"],
        ...["-extfile", `${id}.ext`, "-out", `${id}.crt`],
      );
      return {
        key: readFileSync(at(`${id}.key`), "utf8"),
        cert: readFileSync(at(`${id}.crt`), "utf8"),
      };
    },
    remove() {
      rmSync(directory, { recursive: true, force: true });
    },
  };
}
