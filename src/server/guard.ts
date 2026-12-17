/**
 * Lightweight guard instead of adding the `server-only` package.
 * `next/headers` also fails at build time if these modules reach the client.
 */
export function assertServerOnly(moduleName: string) {
  if (typeof window !== "undefined") {
    throw new Error(
      `${moduleName} is server-only and must not be imported from client code.`,
    );
  }
}
