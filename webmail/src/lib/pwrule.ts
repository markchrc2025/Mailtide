// Password rules, kept free of imports so the test runner can load them.
export const PW_MIN = 12;
export const PW_MAX = 128;

/** Why a new password can't be used, or null when it can. */
export function passwordProblem(next: string, current: string, again?: string): string | null {
  if (next.length < PW_MIN) return `Use at least ${PW_MIN} characters.`;
  if (next.length > PW_MAX) return `Use at most ${PW_MAX} characters.`;
  if (next === current) return "Choose a password different from your current one.";
  if (again !== undefined && next !== again) return "The two passwords don't match.";
  return null;
}
