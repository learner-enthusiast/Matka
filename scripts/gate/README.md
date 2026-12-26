# Verification of remote answers

Development only. Nothing here ships. Use it as described in the [test plan](../../docs/testing/test-plan.md).

| Path                                   | Purpose                                                                                                       |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `src/main.ts`, `batch.ts`, `family.ts` | The campaign: batches, seeds, scenario IDs, results                                                           |
| `src/families/`                        | Generators, and for each a model that knows the expected outcome                                              |
| `src/sensitivity.ts`                   | Plants defects in compiled files, checks that a family notices, and restores them. Run nothing else meanwhile |
| `src/load.ts`                          | Speed and resources against fixed limits                                                                      |
| `lab/dashboard.ts`                     | Real agents on three logical machines, answered on the real dashboard by two Clerk people                     |
| `lab/phone-app.ts`                     | Builds the phone app as a standalone release for an emulator                                                  |
| `lab/mobile.ts`, `phone.ts`            | The same real agents, answered in the phone app on an emulator                                                |

To add a scenario, extend a family's generator and its model. Do not derive the expected outcome from the product's own code. When something fails, add the shrunk input to `examples`, fix the cause, and note both in the [journal](../../docs/testing/failure-journal.md).

## Phone lab

It needs an Android emulator of its own (never a phone in use, since it clears the app and changes the screen size), `adb`, and [Maestro](https://maestro.dev) unpacked in a directory that you name:

```sh
ANDROID_HOME=SDK node lab/phone-app.ts /path/app.apk     # first, without the emulator running
MATKA_LAB_PHONE=emulator-5580 MATKA_LAB_TOOLS=/path MATKA_LAB_APK=/path/app.apk node lab/mobile.ts --record
```

`MATKA_LAB_TOOLS` contains `maestro/bin/maestro`. The build takes about 4 GB of memory and the emulator as much again.
