function twoDigits(value: number) {
  return String(value).padStart(2, "0");
}

export function dateInputValue(date: Date) {
  return `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`;
}

export function monthPeriod(date: Date) {
  const year = date.getFullYear();
  const month = date.getMonth();
  const lastDay = new Date(year, month + 1, 0).getDate();
  const prefix = `${year}-${twoDigits(month + 1)}`;
  return { start: `${prefix}-01`, end: `${prefix}-${twoDigits(lastDay)}` };
}
