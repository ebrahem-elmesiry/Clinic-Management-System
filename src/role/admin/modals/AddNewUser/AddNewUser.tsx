"use client";

import { Plus } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { Dialog, DialogContent } from "@/shared/components/ui/dialog";
import type { AddNewUserProps } from "@/role/admin/types/user-management";
import FirstFace from "./FirstFace";
import SecondFace from "./SecondFace";

export default function AddNewUser({
  open,
  face,
  editingUser,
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
  openCreate,
  handleOpenChange,
  handleNext,
  handleBack,
  handleSubmit,
}: AddNewUserProps) {
  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <Button type="button" onClick={openCreate}>
        <Plus className="w-5 h-5 mr-2" />
        Add New User
      </Button>
      <DialogContent className="max-w-md">
        {face === 1 && !editingUser ? (
          <FirstFace
            role={commonData.role}
            onSelectRole={(role) =>
              setCommonData((prev) => ({ ...prev, role }))
            }
            onCancel={() => handleOpenChange(false)}
            onNext={handleNext}
          />
        ) : (
          <SecondFace
            commonData={commonData}
            setCommonData={setCommonData}
            doctorData={doctorData}
            setDoctorData={setDoctorData}
            patientData={patientData}
            setPatientData={setPatientData}
            availableSpecialties={availableSpecialties}
            specialtiesLoading={specialtiesLoading}
            isEditing={isEditing}
            saving={saving}
            onCancel={() => handleOpenChange(false)}
            onBack={handleBack}
            onSubmit={handleSubmit}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
