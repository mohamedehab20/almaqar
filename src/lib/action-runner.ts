"use client";

import { useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import type { ActionResult } from "@/server/action";

/**
 * One action of a screen, described once for the public demo and for a real company:
 * - `check`: the rule the screen can test first (shared with the server, e.g. from calc.ts); returns an error code
 * - `save`: the Server Action (real company)
 * - `demo`: what the server would answer, made up in the browser (public demo); may return an error code instead
 * - `apply`: puts the result on the screen (both)
 * - `errors`: messages for specific error codes of this action (e.g. forbidden → "not your step")
 * - `optimistic`: a change shown before the server answers (e.g. a rating); if saving fails, the page reloads
 *   the saved data so the unsaved change does not stay on screen
 */
export type ActionStep<T> = {
  check?: () => string | null | undefined;
  errors?: Partial<Record<string, string>>;
  optimistic?: () => void;
  save: () => Promise<ActionResult<T>>;
  demo: () => T | { error: string };
  apply?: (result: T) => void;
  success?: string | ((result: T) => string);
};

type Options = {
  /** null = the public demo: results come from `demo`, nothing is sent and the page is not reloaded */
  companyId: string | null;
  /** Shows a message (success or error) */
  notify: (message: string) => void;
  /** Turns an error code into a message */
  errorText: (code: string) => string;
};

const isError = (value: unknown): value is { error: string } =>
  typeof value === "object" && value !== null && "error" in value && Object.keys(value).length === 1;

/**
 * The single code path for every action on a screen. The demo and a real company differ only here:
 * where the result comes from, and whether the page reloads its data from the server afterwards.
 * `run` resolves to the result, or null if the action failed (the error was already shown).
 */
export function useActionRunner({ companyId, notify, errorText }: Options) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const demo = companyId === null;

  function finish<T>(step: ActionStep<T>, result: T) {
    step.apply?.(result);
    if (step.success) notify(typeof step.success === "function" ? step.success(result) : step.success);
    return result;
  }

  function run<T>(step: ActionStep<T>): Promise<T | null> {
    const fail = (code: string) => notify(step.errors?.[code] ?? errorText(code));
    const problem = step.check?.();
    if (problem) {
      fail(problem);
      return Promise.resolve(null);
    }
    step.optimistic?.();
    if (demo) {
      const answer = step.demo();
      if (isError(answer)) {
        fail(answer.error);
        return Promise.resolve(null);
      }
      return Promise.resolve(finish(step, answer));
    }
    return new Promise((resolve) => {
      startTransition(async () => {
        // The request itself can fail (offline, a deploy in between): show it like any server error
        const result = await step.save().catch((): ActionResult<T> => ({ ok: false, error: "server_error" }));
        if (!result.ok) {
          fail(result.error);
          if (step.optimistic) router.refresh();
          return resolve(null);
        }
        resolve(finish(step, result.data));
        router.refresh();
      });
    });
  }

  /**
   * The same path for screens whose demo answer is a function that changes the screen itself:
   * `local` applies the change in the demo (or returns an error code), `remote` saves it for a company,
   * and `after` runs on success in both. `errors`: messages for specific codes of this action.
   */
  function runLocal(
    local: () => string | null | void,
    remote: () => Promise<ActionResult<unknown>>,
    success: string,
    after?: () => void,
    errors?: ActionStep<unknown>["errors"],
  ) {
    return run<unknown>({
      errors,
      save: remote,
      demo: () => {
        const problem = local();
        return problem ? { error: problem } : null;
      },
      apply: () => after?.(),
      success,
    });
  }

  return { run, runLocal, pending, demo };
}
