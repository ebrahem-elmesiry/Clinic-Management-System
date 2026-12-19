import { requirePageActor } from "@/server/auth";
import { AuthProvider } from "@/providers/AuthProvider";
import Navbar from "@/shared/components/Navbar/Navbar";
import Sidebar from "@/shared/components/sidebar/Sidebar";

export default async function ShellLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const actor = await requirePageActor();

  return (
    <AuthProvider actor={actor}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-indigo-600 focus:text-white focus:rounded-lg focus:outline-none"
      >
        Skip to main content
      </a>
      <Navbar />
      <div className="flex min-h-screen">
        <Sidebar />
        <main
          id="main-content"
          className="md:ml-60 flex-1 p-6 min-w-0 max-sm:p-4 bg-slate-50 dark:bg-slate-900"
        >
          {children}
        </main>
      </div>
    </AuthProvider>
  );
}
