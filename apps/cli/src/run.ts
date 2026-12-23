export function run(args: string[], version: string) {
  if (args.length === 1 && args[0] === "--version")
    return { code: 0, message: version };
  if (!args.length || (args.length === 1 && args[0] === "--help"))
    return {
      code: 0,
      message:
        "Usage: matka [--help | --version]\n  --help     Show usage\n  --version  Print version",
    };
  return { code: 1, message: "Unknown command. Run matka --help for usage." };
}
