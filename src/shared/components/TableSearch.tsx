"use client";

import React from "react";
import { Loader2, Search } from "lucide-react";
import { Input } from "@/shared/components/ui/input";

interface TableSearchProps {
  placeholder?: string;
  className?: string;
  value?: string;
  onChange?: (value: string) => void;
  onSubmit?: (text: string) => void;
  loading?: boolean;
}

export default function TableSearch({
  placeholder = "Search...",
  className,
  value,
  onChange,
  onSubmit,
  loading = false,
}: TableSearchProps) {
  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    onSubmit?.(value ?? "");
  }

  return (
    <form className={`relative ${className ?? ""}`} onSubmit={handleSubmit}>
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 dark:text-gray-500" />
      <Input
        placeholder={placeholder}
        className={loading ? "pl-10 pr-10" : "pl-10"}
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        disabled={loading}
      />
      {loading && (
        <Loader2 className="w-4 h-4 animate-spin text-gray-400 dark:text-gray-500 absolute right-3 top-1/2 -translate-y-1/2" />
      )}
    </form>
  );
}
