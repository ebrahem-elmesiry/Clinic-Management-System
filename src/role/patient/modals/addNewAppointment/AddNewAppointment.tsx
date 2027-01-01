"use client";

import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/shared/components/ui/dialog";
import { TimePicker, TimePickerPanel } from "@/components/reui/time-picker";

import { Label } from "@/shared/components/ui/label";
import { format, parseISO } from "date-fns";
import { Loader2, Plus } from "lucide-react";
import { Calendar } from "@/shared/components/ui/calendar";
import { Card } from "@/shared/components/ui/card";
import useAddNewAppointment from "./useAddNewAppointment";
import { UseAddNewAppointmentProps } from "../../types/appointment";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { WEEK_DAY_NAMES } from "@/role/admin/constants/clinicInfo";

export default function AddNewAppointmentModal(
  props: UseAddNewAppointmentProps,
) {
  const {
    form,
    handleDetailsChange,
    handleScheduleChange,
    workTime,
    handleBusyAppointment,
    handleSchedule,
    handleOpenChange,
    clinicInfo,
    isInitialLoading,
    loadError,
    retryLoad,
    isBookedLoading,
    isSubmitting,
    submitError,
    specialties,
    specialty_price,
  } = useAddNewAppointment(props);

  const isFollowUp = Boolean(props.isFollowUp);
  const isLoadingBooking =
    !isFollowUp && (isInitialLoading || (!clinicInfo && !loadError));
  const isTimePickerDisabled = !form.date || isSubmitting || isBookedLoading;

  return (
    <Dialog open={props.open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="w-5 h-5 mr-2" />
          New Appointment
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Schedule New Appointment</DialogTitle>
        </DialogHeader>
        {loadError ? (
          <div className="space-y-4 py-2">
            <p className="text-sm text-red-600">{loadError}</p>
            <div className="flex gap-3">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => handleOpenChange(false)}
              >
                Cancel
              </Button>
              <Button type="button" className="flex-1" onClick={retryLoad}>
                Retry
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSchedule} className="space-y-4 mt-4">
            <div>
              <Label htmlFor="patient">Patient Name</Label>
              <Input
                id="patient"
                placeholder="Select or search patient"
                className="mt-2"
                value={form.patientName}
                disabled={!isFollowUp || isSubmitting}
                onChange={(e) =>
                  handleDetailsChange("patientName", e.target.value)
                }
              />
            </div>
            <div>
              <Label htmlFor="specialty">Specialty</Label>
              {isLoadingBooking ? (
                <div className="mt-2 flex h-9 w-full items-center gap-2 rounded-md border border-input bg-input-background dark:bg-input/30 px-3 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Loading specialties...</span>
                </div>
              ) : (
                <Select
                  value={form.specialty_id}
                  onValueChange={(value) =>
                    handleScheduleChange("specialty_id", value)
                  }
                  disabled={isSubmitting}
                >
                  <SelectTrigger className="mt-2">
                    <SelectValue placeholder="Choose Specialty" />
                  </SelectTrigger>
                  <SelectContent>
                    {specialties.map((specialty) => (
                      <SelectItem key={specialty.id} value={specialty.id}>
                        {specialty.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            <div className="flex flex-col sm:flex-row">
              <div
                onClick={() => {
                  if (isSubmitting) return;
                  if (!form.specialty_id) {
                    toast.info("please choose specialty first");
                    return;
                  }
                }}
              >
                <Label htmlFor="date">Date</Label>
                <Calendar
                  classNames={{
                    today:
                      "bg-gray-200 dark:bg-slate-700 rounded-md text-gray-900 dark:text-white",
                    day_button:
                      "hover:bg-gray-100 dark:hover:bg-slate-700 data-[selected-single=true]:bg-black data-[selected-single=true]:text-white data-[selected-single=true]:hover:bg-black dark:data-[selected-single=true]:bg-white dark:data-[selected-single=true]:text-black dark:data-[selected-single=true]:hover:bg-white data-[today=true]:data-[selected-single=true]:bg-black data-[today=true]:data-[selected-single=true]:text-white dark:data-[today=true]:data-[selected-single=true]:bg-white dark:data-[today=true]:data-[selected-single=true]:text-black",
                  }}
                  hideNavigation={!form.specialty_id}
                  mode="single"
                  selected={form.date ? parseISO(form.date) : undefined}
                  onSelect={(date) => {
                    if (date) {
                      handleScheduleChange("date", format(date, "yyyy-MM-dd"));
                    }
                  }}
                  disabled={(date) =>
                    isSubmitting ||
                    !form.specialty_id ||
                    !clinicInfo?.working_days.includes(
                      WEEK_DAY_NAMES[date.getDay()],
                    )
                  }
                />
              </div>
              <div
                onClick={() => {
                  if (form.date || isSubmitting) return;
                  toast.info("please choose date first");
                }}
                className="flex flex-col gap-4"
              >
                <Label id="Choose Time">Time</Label>
                <Card className="w-fit py-0">
                  <TimePicker
                    min={workTime.start}
                    max={workTime.end}
                    value={form.time}
                    onValueChange={(v: string | null) =>
                      handleScheduleChange("time", v ?? "")
                    }
                    disabled={isTimePickerDisabled}
                    isTimeDisabled={handleBusyAppointment}
                    aria-label="Choose Time"
                    hourCycle={12}
                  >
                    <TimePickerPanel
                      autoCapitalize={"words"}
                      className={cn(
                        isTimePickerDisabled ? "opacity-35" : "opacity-100",
                      )}
                    />
                  </TimePicker>
                </Card>
                {isBookedLoading && (
                  <p className="text-xs text-muted-foreground">
                    Loading available times...
                  </p>
                )}
              </div>
            </div>
            {!isFollowUp && (
              <div>
                <Label htmlFor="reason">Reason (optional)</Label>
                <Input
                  id="reason"
                  placeholder="Reason for visit"
                  className="mt-2"
                  value={form.reason}
                  disabled={isSubmitting}
                  onChange={(e) =>
                    handleDetailsChange("reason", e.target.value)
                  }
                />
              </div>
            )}
            <div className="flex items-center justify-between rounded-lg border p-4">
              <div>
                <p className="text-sm font-medium">Appointment Price</p>
                <p className="text-xs text-muted-foreground">
                  Total amount for this appointment
                </p>
              </div>

              <p className="text-lg font-semibold">{specialty_price} EGP</p>
            </div>
            {submitError && (
              <p className="text-sm text-red-600" role="alert">
                {submitError}
              </p>
            )}
            <div className="flex gap-3 pt-4">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                disabled={isSubmitting}
                onClick={() => handleOpenChange(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="flex-1"
                disabled={isSubmitting || isInitialLoading}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Scheduling...
                  </>
                ) : props.isFollowUp ? (
                  "Save Appointment"
                ) : (
                  "Schedule"
                )}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
