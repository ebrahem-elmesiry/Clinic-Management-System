export type AppErrorCode =
  | "AUTH_REQUIRED"
  | "ACCOUNT_DISABLED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "INVALID_INPUT"
  | "INVALID_STATE"
  | "SLOT_TAKEN"
  | "CONFLICT"
  | "UNKNOWN";

type RpcErrorLike = {
  message?: string;
  code?: string;
  details?: string | null;
  hint?: string | null;
};

const KNOWN_CODES: AppErrorCode[] = [
  "AUTH_REQUIRED",
  "ACCOUNT_DISABLED",
  "FORBIDDEN",
  "NOT_FOUND",
  "INVALID_INPUT",
  "INVALID_STATE",
  "SLOT_TAKEN",
  "CONFLICT",
];

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly details?: unknown;
  readonly sqlState?: string;

  constructor(
    code: AppErrorCode,
    message: string,
    options?: { details?: unknown; sqlState?: string },
  ) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.details = options?.details;
    this.sqlState = options?.sqlState;
  }
}

/**
 * RPC errors arrive as `CODE|message` from the SQL functions.
 * Database constraint errors are mapped to a safe user-facing message.
 */
export function appErrorFromRpc(error: RpcErrorLike): AppError {
  const rawMessage = error.message ?? "An unexpected error occurred";

  const [prefix, ...rest] = rawMessage.split("|");
  if (KNOWN_CODES.includes(prefix as AppErrorCode)) {
    return new AppError(prefix as AppErrorCode, rest.join("|") || rawMessage, {
      details: error.details,
      sqlState: error.code,
    });
  }

  if (error.code === "23505") {
    return new AppError("CONFLICT", "This record already exists", {
      details: error.details,
      sqlState: error.code,
    });
  }

  if (error.code === "23514") {
    return new AppError("INVALID_INPUT", "The data does not match the clinic rules", {
      details: error.details,
      sqlState: error.code,
    });
  }

  if (error.code === "23503") {
    return new AppError("INVALID_INPUT", "A related record was not found", {
      details: error.details,
      sqlState: error.code,
    });
  }

  if (error.code === "22P02") {
    return new AppError("INVALID_INPUT", "Invalid input value", {
      details: error.details,
      sqlState: error.code,
    });
  }

  if (error.code === "42501") {
    return new AppError("FORBIDDEN", "You do not have permission to perform this action", {
      details: error.details,
      sqlState: error.code,
    });
  }

  return new AppError("UNKNOWN", rawMessage, {
    details: error.details,
    sqlState: error.code,
  });
}
