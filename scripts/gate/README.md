# Verification of remote answers

Development only. Nothing here ships. Use it as described in the [test plan](../../docs/testing/test-plan.md).

| Path                                   | Purpose                                                                                                       |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `src/main.ts`, `batch.ts`, `family.ts` | The campaign: batches, seeds, scenario IDs, results                                                           |
| `src/families/`                        | Generators, and for each a model that knows the expected outcome                                              |
| `src/sensitivity.ts`                   | Plants defects in compiled files, checks that a family notices, and restores them. Run nothing else meanwhile |
| `src/load.ts`                          | Speed and resources against fixed limits                                                                      |
| `lab/dashboard.ts`                     | Real agents on three logical machines, answered on the real dashboard by two Clerk people                     |

To add a scenario, extend a family's generator and its model. Do not derive the expected outcome from the product's own code. When something fails, add the shrunk input to `examples`, fix the cause, and note both in the [journal](../../docs/testing/failure-journal.md).
