import type { Prisma, LeaveBalance } from '@prisma/client';
type Tx = Prisma.TransactionClient;

// Lock in the same order when reserving days and changing annual limits.
export async function lockType(tx: Tx, id: number) {
  const [row] = await tx.$queryRaw<
    { is_paid: boolean }[]
  >`SELECT is_paid FROM leave_types WHERE id=${id} FOR SHARE`;
  return row;
}
export async function lockBalance(tx: Tx, user: number, type: number, year: number) {
  const [row] = await tx.$queryRaw<LeaveBalance[]>`SELECT * FROM leave_balances
 WHERE user_id=${user} AND leave_type_id=${type} AND year=${year} FOR UPDATE`;
  return row;
}
export async function pending(
  tx: Tx,
  user: number,
  type: number,
  year: number,
  skip?: number,
) {
  const [row] = await tx.$queryRaw<{ days: number }[]>`
 SELECT coalesce(sum(days),0)::int AS days FROM v_request_years
 WHERE user_id=${user} AND leave_type_id=${type} AND year=${year}
 AND status='pending' AND id IS DISTINCT FROM ${skip ?? null}::int`;
  return row.days;
}
