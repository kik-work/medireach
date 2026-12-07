import { runInDb } from "@/lib/data";

const ERRORS = {
  readonly: "Saving is paused because the database cannot be reached. Try again in a minute.",
  failed: "Your change could not be saved. Try again.",
} as const;

/**
 * Wraps a route handler: it runs on the latest data from MongoDB and answers only once its changes are
 * stored. When they cannot be stored the answer is 503 instead. In file mode it only runs the handler.
 */
export function withDb<A extends unknown[]>(handler: (...args: A) => Response | Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    const run = await runInDb(() => handler(...args));
    return run.ok ? run.value : Response.json({ error: ERRORS[run.error] }, { status: 503 });
  };
}
