export function handleTime(value: string) {
  const hours = Number(value.split(":")[0] === "00" ? 0 : value.split(":")[0]);
  const minutes = value.split(":")[1];
  const timeOfDay = hours >= 0 && hours <= 11 ? "AM" : "PM";
  const convertedHours = hours > 12 ? hours - 12 : hours === 0 ? 12 : hours;
  const time = `${convertedHours}:${minutes}`;
  return `${time} ${timeOfDay}`;
}

export function calcAge(birthDayValue: string): number {
  if (!birthDayValue) return 0;
  const birth = new Date(birthDayValue);
  if (Number.isNaN(birth.getTime())) return 0;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return Math.max(0, age);
}
