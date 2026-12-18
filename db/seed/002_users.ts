import type { Prisma } from '@prisma/client';
import { hashPassword } from '../../src/common/password';

export async function seedUsers(tx: Prisma.TransactionClient) {
  const departments = await tx.department.findMany({ orderBy: { id: 'asc' } });
  const hr = await tx.department.findUniqueOrThrow({ where: { name: 'Nhân sự' } });
  await tx.user.create({
    data: {
      email: 'hr@demo.com',
      password_hash: await hashPassword('Password123!'),
      full_name: 'HR Demo',
      role: 'hr_admin',
      department_id: hr.id,
      hired_at: new Date('2020-01-01'),
    },
  });
  const managerHash = await hashPassword('Password123!');
  const managers = departments.flatMap((d) =>
    [1, 2, 3].map((n) => {
      const demo = d.name === 'Kỹ thuật' && n === 1;
      return {
        email: demo ? 'manager@demo.com' : `manager${d.id}-${n}@example.invalid`,
        password_hash: demo ? managerHash : '!',
        full_name: `Quản lý ${d.name} ${n}`,
        role: 'manager',
        department_id: d.id,
        hired_at: new Date('2021-01-01'),
      };
    }),
  );
  await tx.user.createMany({ data: managers });
  const team = await tx.user.findMany({
    where: { role: 'manager' },
    orderBy: { id: 'asc' },
    select: { id: true, email: true, department_id: true },
  });
  const demoManager = team.find((m) => m.email === 'manager@demo.com')!;
  const ordered = [demoManager, ...team.filter((m) => m.id !== demoManager.id)];
  const employeeHash = await hashPassword('Password123!');
  const employees = Array.from({ length: 1981 }, (_, index) => {
    const manager = ordered[index % ordered.length];
    return {
      email: index === 0 ? 'employee@demo.com' : `employee${index + 1}@example.invalid`,
      password_hash: index === 0 ? employeeHash : '!',
      full_name: `Nhân viên ${index + 1}`,
      role: 'employee',
      manager_id: manager.id,
      department_id: manager.department_id,
      hired_at: new Date('2023-01-01'),
    };
  });
  await tx.user.createMany({ data: employees });
}
