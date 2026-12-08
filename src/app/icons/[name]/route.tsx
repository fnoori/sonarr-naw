import { appIconResponse } from "@/lib/app-icon";

// PNG icons listed in the web app manifest.
const ICONS: Record<string, { size: number; inset?: number }> = {
  "icon-192.png": { size: 192 },
  "icon-512.png": { size: 512 },
  "maskable-512.png": { size: 512, inset: 0.8 },
};

export function generateStaticParams() {
  return Object.keys(ICONS).map((name) => ({ name }));
}

export async function GET(_req: Request, ctx: RouteContext<"/icons/[name]">) {
  const { name } = await ctx.params;
  const icon = ICONS[name];
  if (!icon) return new Response("Not found", { status: 404 });
  return appIconResponse(icon.size, { inset: icon.inset });
}
