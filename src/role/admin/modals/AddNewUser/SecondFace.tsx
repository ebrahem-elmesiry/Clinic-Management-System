"use client";

import { Loader2 } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { DialogHeader, DialogTitle } from "@/shared/components/ui/dialog";
import { Label } from "@/shared/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";
import type {
  PatientGender,
  SecondFaceProps,
} from "@/role/admin/types/user-management";

export default function SecondFace({
  commonData,
  setCommonData,
  doctorData,
  setDoctorData,
  patientData,
  setPatientData,
  availableSpecialties,
  specialtiesLoading,
  isEditing,
  saving,
  onCancel,
  onBack,
  onSubmit,
}: SecondFaceProps) {
  const role = commonData.role;
  const isRoleDoctor = role === "doctor";
  const isRolePatient = role === "patient";

  const specialtyPlaceholder = specialtiesLoading
    ? "Loading specialties..."
    : availableSpecialties.length === 0
      ? "No available specialties"
      : "Select specialty";

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {isEditing ? `Edit ${role}` : `Add ${role ?? "User"}`}
        </DialogTitle>
        {isEditing && <p className="text-xs text-gray-500">Role: {role}</p>}
      </DialogHeader>
      <form onSubmit={onSubmit} className="space-y-4 mt-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label htmlFor="firstName">First Name</Label>
            <Input
              id="firstName"
              placeholder="John"
              className="mt-2"
              value={commonData.firstName}
              onChange={(e) =>
                setCommonData((p) => ({ ...p, firstName: e.target.value }))
              }
            />
          </div>
          <div>
            <Label htmlFor="lastName">Last Name</Label>
            <Input
              id="lastName"
              placeholder="Doe"
              className="mt-2"
              value={commonData.lastName}
              onChange={(e) =>
                setCommonData((p) => ({ ...p, lastName: e.target.value }))
              }
            />
          </div>
        </div>

        {isRoleDoctor && (
          <>
            <div>
              <Label htmlFor="specialty">Specialty / Department</Label>
              <Select
                value={doctorData.specialtyId || undefined}
                onValueChange={(value) =>
                  setDoctorData((p) => ({ ...p, specialtyId: value }))
                }
                disabled={
                  specialtiesLoading || availableSpecialties.length === 0
                }
              >
                <SelectTrigger className="mt-2">
                  <SelectValue placeholder={specialtyPlaceholder} />
                </SelectTrigger>
                <SelectContent>
                  {availableSpecialties.map((option) => (
                    <SelectItem key={option.id} value={option.id}>
                      {option.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="john@example.com"
                className="mt-2"
                value={doctorData.email}
                onChange={(e) =>
                  setDoctorData((p) => ({ ...p, email: e.target.value }))
                }
              />
            </div>
          </>
        )}

        {isRolePatient && (
          <>
            <div>
              <Label htmlFor="phone">Phone Number</Label>
              <Input
                id="phone"
                type="tel"
                placeholder="01012345678"
                className="mt-2"
                value={patientData.phone}
                onChange={(e) =>
                  setPatientData((p) => ({ ...p, phone: e.target.value }))
                }
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="dateOfBirth">Date of Birth</Label>
                <Input
                  id="dateOfBirth"
                  type="date"
                  className="mt-2"
                  value={patientData.dateOfBirth}
                  onChange={(e) =>
                    setPatientData((p) => ({
                      ...p,
                      dateOfBirth: e.target.value,
                    }))
                  }
                />
              </div>

              <div>
                <Label htmlFor="gender">Gender</Label>
                <Select
                  value={patientData.gender || undefined}
                  onValueChange={(value) =>
                    setPatientData((p) => ({
                      ...p,
                      gender: value as PatientGender | "",
                    }))
                  }
                >
                  <SelectTrigger className="mt-2">
                    <SelectValue placeholder="Select gender" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="male">Male</SelectItem>
                    <SelectItem value="female">Female</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </>
        )}

        {!isEditing && (
          <div>
            <Label htmlFor="password">Temporary password</Label>
            <Input
              id="password"
              type="password"
              placeholder="••••••••"
              className="mt-2"
              value={commonData.password}
              onChange={(e) =>
                setCommonData((p) => ({ ...p, password: e.target.value }))
              }
            />
          </div>
        )}

        <div className="flex gap-3 pt-4">
          {isEditing ? (
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={onCancel}
              disabled={saving}
            >
              Cancel
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={onBack}
              disabled={saving}
            >
              Back
            </Button>
          )}
          <Button type="submit" className="flex-1" disabled={saving}>
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            {saving
              ? "Saving..."
              : isEditing
                ? "Save Changes"
                : "Add User"}
          </Button>
        </div>
      </form>
    </>
  );
}
