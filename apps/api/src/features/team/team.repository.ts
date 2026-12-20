import { dayToDate, type Db } from '../../shared/database/prisma';

export type TeamMember = { id: string; displayName: string; active: boolean };
const MEMBER_FIELDS = { id: true, displayName: true, active: true } as const;
export function listMembers(db: Db, restaurantId: string): Promise<TeamMember[]> {
  return db.teamMember.findMany({
    where: { restaurantId },
    orderBy: [{ displayName: 'asc' }, { id: 'asc' }],
    select: MEMBER_FIELDS,
  });
}

export function insertMember(
  db: Db,
  member: { id: string; restaurantId: string; displayName: string; now: Date },
): Promise<TeamMember> {
  return db.teamMember.create({
    data: {
      id: member.id,
      restaurantId: member.restaurantId,
      displayName: member.displayName,
      createdAt: member.now,
    },
    select: MEMBER_FIELDS,
  });
}
export async function setMemberActive(
  db: Db,
  restaurantId: string,
  memberId: string,
  active: boolean,
): Promise<TeamMember | null> {
  const rows = await db.teamMember.updateManyAndReturn({
    where: { id: memberId, restaurantId },
    data: { active },
    select: MEMBER_FIELDS,
  });
  return rows[0] ?? null;
}
export async function findActiveMemberIds(
  db: Db,
  restaurantId: string,
  memberIds: string[],
): Promise<string[]> {
  const rows = await db.teamMember.findMany({
    where: { restaurantId, active: true, id: { in: memberIds } },
    select: { id: true },
  });
  return rows.map((row) => row.id);
}

export async function listPresentMemberIds(db: Db, restaurantId: string, date: string): Promise<string[]> {
  const rows = await db.shift.findMany({
    where: { restaurantId, businessDate: dayToDate(date) },
    select: { memberId: true },
  });
  return rows.map((row) => row.memberId);
}
export async function replaceShift(
  db: Db,
  restaurantId: string,
  date: string,
  memberIds: string[],
): Promise<void> {
  const businessDate = dayToDate(date);
  await db.shift.deleteMany({ where: { restaurantId, businessDate } });
  await db.shift.createMany({
    data: memberIds.map((memberId) => ({ restaurantId, memberId, businessDate })),
  });
}
