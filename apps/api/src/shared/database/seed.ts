import type { PrismaClient } from '../../generated/prisma/client';

export const DEMO_RESTAURANT = {
  id: '00000000-0000-4000-8000-000000000001',
  slug: 'le-bistrot',
  name: 'Le Bistrot',
  timezone: 'Europe/Paris',
};

export const DEMO_MEMBERS = [
  { id: '00000000-0000-4000-8000-0000000000a1', displayName: 'Alice' },
  { id: '00000000-0000-4000-8000-0000000000a2', displayName: 'Bruno' },
  { id: '00000000-0000-4000-8000-0000000000a3', displayName: 'Chloé' },
  { id: '00000000-0000-4000-8000-0000000000a4', displayName: 'Karim' },
];

export async function seedDemoData(db: PrismaClient): Promise<void> {
  await db.restaurant.createMany({ data: [DEMO_RESTAURANT], skipDuplicates: true });
  await db.teamMember.createMany({
    data: DEMO_MEMBERS.map((member) => ({ ...member, restaurantId: DEMO_RESTAURANT.id })),
    skipDuplicates: true,
  });
}
