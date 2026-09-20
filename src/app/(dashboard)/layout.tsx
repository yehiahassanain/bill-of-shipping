import { seedCategoriesIfEmpty } from '@/lib/db';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  // Seed the 6 required categories on first load if DB is empty
  seedCategoriesIfEmpty();
  return <>{children}</>;
}
