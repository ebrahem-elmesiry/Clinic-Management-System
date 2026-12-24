import type { Dispatch, FormEvent, SetStateAction } from "react";
import type {
  DoctorAccountData,
  PatientAccountData,
} from "@/shared/types/auth";

export type ManagedRole = "doctor" | "patient";

export type PatientGender = "male" | "female";

export type SpecialtyOption = {
  id: string;
  name: string;
};

export type DoctorUser = DoctorAccountData & {
  email: string;
};

export type PatientUser = PatientAccountData;

export type UserRecord = DoctorUser | PatientUser;

// ------------------------------------------------------------
// User Management form shared types
// ------------------------------------------------------------

export type CommonFormData = {
  role: ManagedRole | undefined;
  firstName: string;
  lastName: string;
  password: string;
};

export type DoctorFormData = {
  email: string;
  specialtyId: string;
};

export type PatientFormData = {
  phone: string;
  dateOfBirth: string;
  gender: PatientGender | "";
};

export type UserSaveMode = "created" | "updated";

export type UserFormSharedProps = {
  commonData: CommonFormData;
  setCommonData: Dispatch<SetStateAction<CommonFormData>>;
  doctorData: DoctorFormData;
  setDoctorData: Dispatch<SetStateAction<DoctorFormData>>;
  patientData: PatientFormData;
  setPatientData: Dispatch<SetStateAction<PatientFormData>>;
  availableSpecialties: SpecialtyOption[];
  specialtiesLoading: boolean;
  isEditing: boolean;
  saving: boolean;
};

export type SecondFaceProps = UserFormSharedProps & {
  onCancel: () => void;
  onBack: () => void;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
};

export type AddNewUserProps = UserFormSharedProps & {
  open: boolean;
  face: 1 | 2;
  editingUser: UserRecord | null;
  openCreate: () => void;
  handleOpenChange: (open: boolean) => void;
  handleNext: () => void;
  handleBack: () => void;
  handleSubmit: (e: FormEvent<HTMLFormElement>) => void;
};
