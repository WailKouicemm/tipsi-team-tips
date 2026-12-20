import type { PrismaClient } from '../../generated/prisma/client';
import { hashPassword } from '../utils/password';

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

export const DEMO_MANAGER = {
  id: '00000000-0000-4000-8000-0000000000b1',
  username: 'bistrot',
  password: 'bistrot-demo',
};

export async function seedDemoData(db: PrismaClient): Promise<void> {
  await db.restaurant.createMany({ data: [DEMO_RESTAURANT], skipDuplicates: true });
  await db.teamMember.createMany({
    data: DEMO_MEMBERS.map((member) => ({ ...member, restaurantId: DEMO_RESTAURANT.id })),
    skipDuplicates: true,
  });
  const alreadyCreated = await db.manager.findUnique({ where: { username: DEMO_MANAGER.username } });
  if (!alreadyCreated) {
    await db.manager.create({
      data: {
        id: DEMO_MANAGER.id,
        restaurantId: DEMO_RESTAURANT.id,
        username: DEMO_MANAGER.username,
        passwordHash: await hashPassword(DEMO_MANAGER.password),
      },
    });
  }
}
