"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

export default function AppointmentFilterHook() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState(searchParams.get("search") ?? "");

  useEffect(() => {
    setSearch(searchParams.get("search") ?? "");
  }, [searchParams]);

  function replaceParams(update: (params: URLSearchParams) => void) {
    const params = new URLSearchParams(searchParams.toString());
    update(params);
    const query = params.toString();

    startTransition(() => {
      router.replace(query ? `${pathname}?${query}` : pathname, {
        scroll: false,
      });
    });
  }

  function handleSearch(text: string) {
    replaceParams((params) => {
      if (!text) {
        params.delete("search");
      } else {
        params.set("search", text);
      }
    });
  }

  function handleFilter(type: "status" | "specialty", value: string) {
    replaceParams((params) => {
      if (!value || value === "all") {
        params.delete(type);
      } else {
        params.set(type, value);
      }
    });
  }

  return {
    search,
    setSearch,
    handleSearch,
    handleFilter,
    isPending,
    selectedStatus: searchParams.get("status") ?? "all",
    selectedSpecialty: searchParams.get("specialty") ?? "all",
  };
}
