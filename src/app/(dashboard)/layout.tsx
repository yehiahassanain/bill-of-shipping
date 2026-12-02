import { seedCategoriesIfEmpty } from '@/lib/db';

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  try {
    await seedCategoriesIfEmpty();
  } catch (err) {
    // Log without crashing SSR; API routes surface actionable config errors to the dashboard UI.
    console.error('Failed to initialize database in DashboardLayout:', err);
  }
  return <>{children}</>;
}
