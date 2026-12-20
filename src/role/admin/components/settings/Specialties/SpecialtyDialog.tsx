"use client";

import { useEffect, useState } from "react";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/components/ui/dialog";
import {
  specialtySchema,
  type SpecialtyInput,
  type SpecialtySettings,
} from "@/role/admin/validations/settings/validation";

interface SpecialtyDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  specialty: SpecialtySettings | null;
  saving: boolean;
  onSubmit: (input: SpecialtyInput) => Promise<boolean>;
}

type FieldErrors = {
  name?: string;
  consultation_price?: string;
  follow_up_price?: string;
};

export default function SpecialtyDialog({
  open,
  onOpenChange,
  specialty,
  saving,
  onSubmit,
}: SpecialtyDialogProps) {
  const [name, setName] = useState("");
  const [consultation, setConsultation] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});

  useEffect(() => {
    if (!open) return;

    setName(specialty?.name ?? "");
    setConsultation(
      specialty ? String(specialty.consultation_price) : "",
    );
    setFollowUp(specialty ? String(specialty.follow_up_price) : "");
    setErrors({});
  }, [open, specialty]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const result = specialtySchema.safeParse({
      name,
      consultation_price: Number(consultation),
      follow_up_price: Number(followUp),
    });

    if (!result.success) {
      const fieldErrors = result.error.flatten().fieldErrors;
      setErrors({
        name: fieldErrors.name?.[0],
        consultation_price: fieldErrors.consultation_price?.[0],
        follow_up_price: fieldErrors.follow_up_price?.[0],
      });
      return;
    }

    setErrors({});
    const saved = await onSubmit(result.data);

    if (saved) {
      onOpenChange(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {specialty ? "Edit Specialty" : "Add Specialty"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="specialty-name">Name</Label>
            <Input
              id="specialty-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Cardiologist"
            />
            {errors.name && (
              <p className="text-xs text-red-600 dark:text-red-400">
                {errors.name}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="specialty-consultation">
                Consultation Fee
              </Label>
              <Input
                id="specialty-consultation"
                type="number"
                min={10}
                value={consultation}
                onChange={(event) => setConsultation(event.target.value)}
                placeholder="200"
              />
              {errors.consultation_price && (
                <p className="text-xs text-red-600 dark:text-red-400">
                  {errors.consultation_price}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="specialty-follow-up">Follow-up Fee</Label>
              <Input
                id="specialty-follow-up"
                type="number"
                min={10}
                value={followUp}
                onChange={(event) => setFollowUp(event.target.value)}
                placeholder="100"
              />
              {errors.follow_up_price && (
                <p className="text-xs text-red-600 dark:text-red-400">
                  {errors.follow_up_price}
                </p>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
