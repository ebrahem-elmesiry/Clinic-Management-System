"use client";

import { Calendar, Lock, Phone, User } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { TabsContent } from "@/shared/components/ui/tabs";
import { PHONE_COUNTRY_CODES } from "@/shared/constants/phone";
import { RegisterProps } from "../types/types";

export default function Register({
  form,
  updateForm,
  pending,
  onSubmit,
}: RegisterProps) {
  return (
    <TabsContent value="register">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <div>
          <Label
            htmlFor="fullname"
            className="text-gray-700 dark:text-gray-300"
          >
            Full Name
          </Label>
          <div className="relative mt-2">
            <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 dark:text-gray-500" />
            <Input
              id="fullname"
              type="text"
              placeholder="John Doe"
              value={form.fullName}
              onChange={(e) => updateForm("fullName", e.target.value)}
              className="pl-10"
            />
          </div>
        </div>

        <div>
          <Label
            htmlFor="reg-phone"
            className="text-gray-700 dark:text-gray-300"
          >
            Phone Number
          </Label>
          <div className="mt-2 flex gap-2">
            <select
              aria-label="Country code"
              value={form.phoneCountryCode}
              onChange={(e) =>
                updateForm("phoneCountryCode", e.target.value)
              }
              disabled={PHONE_COUNTRY_CODES.length === 1}
              className="flex h-9 w-20 shrink-0 rounded-md border border-input bg-transparent px-2 py-1 text-base outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-60 md:text-sm dark:bg-input/30"
            >
              {PHONE_COUNTRY_CODES.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.label}
                </option>
              ))}
            </select>
            <div className="relative flex-1">
              <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 dark:text-gray-500" />
              <Input
                id="reg-phone"
                type="tel"
                inputMode="numeric"
                placeholder="1012345678"
                value={form.phone}
                onChange={(e) => updateForm("phone", e.target.value)}
                className="pl-10"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label
              htmlFor="reg-dob"
              className="text-gray-700 dark:text-gray-300"
            >
              Date of Birth
            </Label>
            <div className="relative mt-2">
              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 dark:text-gray-500" />
              <Input
                id="reg-dob"
                type="date"
                value={form.dateOfBirth}
                onChange={(e) => updateForm("dateOfBirth", e.target.value)}
                className="pl-10"
              />
            </div>
          </div>

          <div>
            <Label
              htmlFor="reg-gender"
              className="text-gray-700 dark:text-gray-300"
            >
              Gender
            </Label>
            <select
              id="reg-gender"
              value={form.gender}
              onChange={(e) =>
                updateForm("gender", e.target.value as "male" | "female")
              }
              className="mt-2 flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-base outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] md:text-sm dark:bg-input/30"
            >
              <option value="male">Male</option>
              <option value="female">Female</option>
            </select>
          </div>
        </div>

        <div>
          <Label
            htmlFor="reg-password"
            className="text-gray-700 dark:text-gray-300"
          >
            Password
          </Label>
          <div className="relative mt-2">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 dark:text-gray-500" />
            <Input
              id="reg-password"
              type="password"
              placeholder="••••••••"
              value={form.password}
              onChange={(e) => updateForm("password", e.target.value)}
              className="pl-10"
            />
          </div>
        </div>

        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? "Creating account..." : "Create Account"}
        </Button>
      </form>
    </TabsContent>
  );
}
