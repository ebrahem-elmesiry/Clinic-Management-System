"use client";

import { Loader2 } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";
import type { CancellationReason } from "@/shared/validation/appointment";

const ADMIN_CANCEL_REASONS: {
  value: CancellationReason;
  label: string;
}[] = [
  { value: "PATIENT_NO_SHOW", label: "Patient did not attend" },
  { value: "DOCTOR_NO_SHOW", label: "Doctor did not attend" },
];

interface AdminCancelDialogProps {
  open: boolean;
  reason: CancellationReason | "";
  cancelingId: string | null;
  onReasonChange: (value: CancellationReason) => void;
  onClose: () => void;
  onConfirm: () => void;
}

export default function AdminCancelDialog({
  open,
  reason,
  cancelingId,
  onReasonChange,
  onClose,
  onConfirm,
}: AdminCancelDialogProps) {
  const isCancelling = Boolean(cancelingId);

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          if (isCancelling) return;
          onClose();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancel Appointment</DialogTitle>
        </DialogHeader>
        <div className="space-y-2">
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Select the cancellation reason.
          </p>
          <Select
            value={reason || undefined}
            onValueChange={(value) =>
              onReasonChange(value as CancellationReason)
            }
            disabled={isCancelling}
          >
            <SelectTrigger>
              <SelectValue placeholder="Choose reason" />
            </SelectTrigger>
            <SelectContent>
              {ADMIN_CANCEL_REASONS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={isCancelling}
            onClick={onClose}
          >
            Keep Appointment
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={!reason || isCancelling}
            onClick={onConfirm}
          >
            {isCancelling ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Cancelling...
              </>
            ) : (
              "Cancel Appointment"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
