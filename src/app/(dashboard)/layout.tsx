import { seedCategoriesIfEmpty } from '@/lib/db';

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  // Seed categories on first load if DB is empty
  await seedCategoriesIfEmpty();
  return <>{children}</>;
}
