/** Postgres SQLSTATE codes the app maps to tRPC errors (docs/01-database.md §4). */
export const PG_UNIQUE_VIOLATION = "23505";

/** How deep to follow `cause`: Drizzle wraps the driver error once, so 5 is generous and stops cycles. */
const MAX_CAUSE_DEPTH = 5;

const hasCode = (value: unknown): value is { code: unknown } =>
  typeof value === "object" && value !== null && "code" in value;

const getCause = (value: unknown): unknown =>
  typeof value === "object" && value !== null && "cause" in value ? value.cause : undefined;

/**
 * True when the error, or one of its causes, is a Postgres unique violation.
 * Drizzle 0.45 wraps driver errors in `DrizzleQueryError`, whose `cause` is the Neon error carrying `code`.
 *
 * In a procedure: `if (isUniqueViolation(error)) throw new TRPCError({ code: "CONFLICT", message: "errors.<slice>.duplicate" });`
 */
export const isUniqueViolation = (error: unknown): boolean => {
  let current: unknown = error;
  for (let depth = 0; depth < MAX_CAUSE_DEPTH && current !== undefined; depth++) {
    if (hasCode(current) && current.code === PG_UNIQUE_VIOLATION) return true;
    current = getCause(current);
  }
  return false;
};
