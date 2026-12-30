import { Doctor, Specialty } from "../types/appointment";

export const APPOINTMENT_STATUSES = [
  "confirmed",
  "in_progress",
  "completed",
  "cancelled",
] as const;

export const doctors: Doctor[] = [
  {
    id: "d1",
    name: "Dr. Ahmed Hassan",
    email: "ahmed@example.com",
    phone: "01012345678",
    specialty_id: "s1",
    specialty_name: "General Physician",
  },
  {
    id: "d2",
    name: "Dr. Mohamed Ali",
    email: "mohamed@example.com",
    phone: "01123456789",
    specialty_id: "s2",
    specialty_name: "Cardiologist",
  },
  {
    id: "d3",
    name: "Dr. Omar Khaled",
    email: "omar@example.com",
    phone: "01234567890",
    specialty_id: "s3",
    specialty_name: "Dermatologist",
  },
];

export const specialties: Specialty[] = [
  {
    id: "s1",
    name: "General Physician",
    doctor_id: "d1",
    price: 300,
  },
  {
    id: "s2",
    name: "Cardiologist",
    doctor_id: "d2",
    price: 500,
  },
  {
    id: "s3",
    name: "Dermatologist",
    doctor_id: "d3",
    price: 400,
  },
];

export const busySchedule = [
  {
    day: "2026-11-11",
    appointments: [
      {
        time: { start: "09:30", end: "10:00" },
        specialty: {
          id: doctors[0].specialty_id,
          name: doctors[0].specialty_name,
        },
      },
      {
        time: { start: "14:00", end: "14:30" },
        specialty: {
          id: doctors[1].specialty_id,
          name: doctors[1].specialty_name,
        },
      },
    ],
  },
  {
    day: "2026-11-10",
    appointments: [
      {
        time: { start: "14:00", end: "14:30" },
        specialty: {
          id: doctors[2].specialty_id,
          name: doctors[2].specialty_name,
        },
      },
      {
        time: { start: "11:00", end: "11:30" },
        specialty: {
          id: doctors[0].specialty_id,
          name: doctors[0].specialty_name,
        },
      },
      {
        time: { start: "13:00", end: "13:30" },
        specialty: {
          id: doctors[1].specialty_id,
          name: doctors[1].specialty_name,
        },
      },
    ],
  },
  {
    day: "2026-11-12",
    appointments: [
      {
        time: { start: "09:30", end: "10:00" },
        specialty: {
          id: doctors[0].specialty_id,
          name: doctors[0].specialty_name,
        },
      },
      {
        time: { start: "12:00", end: "12:30" },
        specialty: {
          id: doctors[2].specialty_id,
          name: doctors[2].specialty_name,
        },
      },
    ],
  },
  {
    day: "2026-10-15",
    appointments: [
      {
        time: { start: "10:00", end: "10:30" },
        specialty: {
          id: doctors[1].specialty_id,
          name: doctors[1].specialty_name,
        },
      },
      {
        time: { start: "11:30", end: "12:00" },
        specialty: {
          id: doctors[0].specialty_id,
          name: doctors[0].specialty_name,
        },
      },
      {
        time: { start: "15:00", end: "15:30" },
        specialty: {
          id: doctors[2].specialty_id,
          name: doctors[2].specialty_name,
        },
      },
    ],
  },
  {
    day: "2026-10-20",
    appointments: [
      {
        time: { start: "08:00", end: "08:30" },
        specialty: {
          id: doctors[2].specialty_id,
          name: doctors[2].specialty_name,
        },
      },
      {
        time: { start: "09:00", end: "09:30" },
        specialty: {
          id: doctors[0].specialty_id,
          name: doctors[0].specialty_name,
        },
      },
      {
        time: { start: "13:30", end: "14:00" },
        specialty: {
          id: doctors[1].specialty_id,
          name: doctors[1].specialty_name,
        },
      },
    ],
  },
  {
    day: "2026-10-25",
    appointments: [
      {
        time: { start: "10:30", end: "11:00" },
        specialty: {
          id: doctors[1].specialty_id,
          name: doctors[1].specialty_name,
        },
      },
      {
        time: { start: "12:30", end: "13:00" },
        specialty: {
          id: doctors[2].specialty_id,
          name: doctors[2].specialty_name,
        },
      },
    ],
  },
  {
    day: "2026-10-27",
    appointments: [
      {
        time: { start: "09:00", end: "09:30" },
        specialty: {
          id: doctors[0].specialty_id,
          name: doctors[0].specialty_name,
        },
      },
      {
        time: { start: "11:00", end: "11:30" },
        specialty: {
          id: doctors[1].specialty_id,
          name: doctors[1].specialty_name,
        },
      },
      {
        time: { start: "14:30", end: "15:00" },
        specialty: {
          id: doctors[2].specialty_id,
          name: doctors[2].specialty_name,
        },
      },
    ],
  },
];
