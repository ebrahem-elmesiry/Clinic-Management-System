// Start Dashboard

import {
  Booking,
  QuickAction,
  StatisticsAdminDashboardType,
  StatisticsCardType,
} from "../types/type";
import { Users, Calendar, DollarSign, UserCheck } from "lucide-react";

export const colorClasses = {
  teal: "from-teal-500 to-teal-600 dark:from-teal-600 dark:to-teal-700",
  blue: "from-blue-500 to-blue-600 dark:from-blue-600 dark:to-blue-700",
  purple:
    "from-purple-500 to-purple-600 dark:from-purple-600 dark:to-purple-700",
  green: "from-green-500 to-green-600 dark:from-green-600 dark:to-green-700",
  Doctors: "from-blue-500 to-blue-600 dark:from-blue-700 dark:to-blue-900",
  Patients: "from-teal-500 to-teal-600 dark:from-teal-700 dark:to-teal-900",
  Inactive: "from-red-500 to-red-600 dark:from-red-700 dark:to-red-900",
  orange:
    "from-orange-500 to-orange-600 dark:from-orange-600 dark:to-orange-700",
};

export const stats: StatisticsAdminDashboardType[] = [
  {
    title: "Total Patients",
    value: "1,284",
    changeValue: "+12%",
    changeLabel: "from last month",
    icon: Users,
    color: colorClasses.Patients,
  },
  {
    title: "Today's Appointments",
    value: "48",
    changeValue: "8",
    changeLabel: "pending confirmation",
    icon: Calendar,
    color: colorClasses.blue,
  },
  {
    title: "Revenue (Monthly)",
    value: "$28,450",
    changeValue: "+18%",
    changeLabel: "from last month",
    icon: DollarSign,
    color: colorClasses.green,
  },
  {
    title: "Active Doctors",
    value: "24",
    changeValue: "2",
    changeLabel: "on leave",
    icon: UserCheck,
    color: colorClasses.Doctors,
  },
];

export const revenueData = [
  { month: "Jan", revenue: 18500 },
  { month: "Feb", revenue: 22000 },
  { month: "Mar", revenue: 19800 },
  { month: "Apr", revenue: 25600 },
  { month: "May", revenue: 24200 },
  { month: "Jun", revenue: 28450 },
];

export const appointmentData = [
  { day: "Mon", appointments: 42 },
  { day: "Tue", appointments: 38 },
  { day: "Wed", appointments: 45 },
  { day: "Thu", appointments: 52 },
  { day: "Fri", appointments: 48 },
  { day: "Sat", appointments: 28 },
  { day: "Sun", appointments: 15 },
];

export const departmentData = [
  { name: "General", value: 35 },
  { name: "Cardiology", value: 25 },
  { name: "Pediatrics", value: 20 },
  { name: "Orthopedics", value: 15 },
  { name: "Other", value: 5 },
];

export const recentBookings: Booking[] = [
  {
    id: 1,
    patient: "John Smith",
    doctor: "Dr. Sarah Johnson",
    time: "10:00 AM",
    status: "confirmed",
  },
  {
    id: 2,
    patient: "Emma Wilson",
    doctor: "Dr. Michael Chen",
    time: "11:30 AM",
    status: "pending",
  },
  {
    id: 3,
    patient: "James Brown",
    doctor: "Dr. Sarah Johnson",
    time: "02:00 PM",
    status: "confirmed",
  },
  {
    id: 4,
    patient: "Lisa Anderson",
    doctor: "Dr. Robert Lee",
    time: "03:30 PM",
    status: "pending",
  },
];

export const actionColorClass = {
  "Add New User": "from-blue-500 to-blue-600",
  "View All Doctors": "from-green-500 to-green-600",
  "Edit Clinic": "from-teal-500 to-teal-600",
};

export const quickActions: QuickAction[] = [
  { label: "Add New User", icon: Users, href: "/admin/user-management?modal=add" },
  {
    label: "View All Doctors",
    icon: UserCheck,
    href: "/admin/user-management?search=doctor",
  },
  { label: "Edit Clinic", icon: UserCheck, href: "/admin/settings?tab=clinic" },
];

// End Dashboard
