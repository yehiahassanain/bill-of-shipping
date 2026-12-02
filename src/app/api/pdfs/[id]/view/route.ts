import { servePdfResponse } from '@/lib/pdf-response';

export async function GET(_req: Request, ctx: RouteContext<'/api/pdfs/[id]/view'>) {
  const { id } = await ctx.params;
  return servePdfResponse(id, 'inline');
}
