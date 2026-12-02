import { servePdfResponse } from '@/lib/pdf-response';

export async function GET(_req: Request, ctx: RouteContext<'/api/pdfs/[id]/download'>) {
  const { id } = await ctx.params;
  return servePdfResponse(id, 'attachment');
}
