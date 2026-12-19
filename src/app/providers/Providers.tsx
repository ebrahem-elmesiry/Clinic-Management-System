"use client";

import { ThemeProvider } from "@/providers/ThemeProvider";
import { Toaster } from "sonner";

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      <Toaster richColors position="top-right" />
      {children}
    </ThemeProvider>
  );
}
