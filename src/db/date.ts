// Prisma maps PostgreSQL DATE to midnight UTC. The API uses plain ISO calendar dates.
export function dateOnly(value: Date) {
  return value.toISOString().slice(0, 10);
}
export function requestDates<T extends { start_date: Date; end_date: Date }>(row: T) {
  const { start_date, end_date, ...rest } = row;
  return { ...rest, start_date: dateOnly(start_date), end_date: dateOnly(end_date) };
}
