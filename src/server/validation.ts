import { z } from "zod";
import { AppError } from "./errors";

export function parseInput<S extends z.ZodType>(
  schema: S,
  input: unknown,
): z.infer<S> {
  const result = schema.safeParse(input);

  if (!result.success) {
    throw new AppError(
      "INVALID_INPUT",
      result.error.issues[0]?.message ?? "Invalid input",
      { details: result.error.flatten() },
    );
  }

  return result.data;
}
