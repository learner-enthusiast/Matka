import { toAppError } from "@matka/core";

/**
 * Wraps every asynchronous controller. Failures travel to the global error
 * handler, which is the only place that logs them and builds a response. Hono
 * passes on only Error objects, so anything else is wrapped here.
 */
export function asyncHandler<Args extends unknown[], Result>(
  handler: (...args: Args) => Promise<Result>,
): (...args: Args) => Promise<Result> {
  return async (...args) => {
    try {
      return await handler(...args);
    } catch (error) {
      throw error instanceof Error ? error : toAppError(error);
    }
  };
}
