"use client";

import { Lock, Mail } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { TabsContent } from "@/shared/components/ui/tabs";
import { LogInProps } from "../types/types";

export default function LogIn({
  form,
  updateForm,
  pending,
  onSubmit,
}: LogInProps) {
  return (
    <TabsContent value="login">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <div>
          <Label
            htmlFor="identifier"
            className="text-gray-700 dark:text-gray-300"
          >
            Email or Phone Number
          </Label>
          <div className="relative mt-2">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 dark:text-gray-500" />
            <Input
              id="identifier"
              type="text"
              placeholder="you@example.com or 01012345678"
              value={form.identifier}
              onChange={(e) => updateForm("identifier", e.target.value)}
              className="pl-10"
            />
          </div>
        </div>

        <div>
          <Label
            htmlFor="password"
            className="text-gray-700 dark:text-gray-300"
          >
            Password
          </Label>
          <div className="relative mt-2">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 dark:text-gray-500" />
            <Input
              id="password"
              type="password"
              placeholder="••••••••"
              value={form.password}
              onChange={(e) => updateForm("password", e.target.value)}
              className="pl-10"
            />
          </div>
        </div>

        {/* <Button variant={"link"} type="button" className="pl-0">
          Forgot password?
        </Button> */}

        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? "Signing in..." : "Sign In"}
        </Button>
      </form>
    </TabsContent>
  );
}
