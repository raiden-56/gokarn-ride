// DEMO MODE ONLY: serves files uploaded to the in-memory demo storage.
// Public "media" files are open; "rental-private" files need a signed token,
// like Supabase signed URLs.
import { NextResponse } from "next/server";
import { isDemoMode } from "@/lib/demo/accounts";
import { demoFile } from "@/lib/demo/client";
import { verifyFileToken } from "@/lib/demo/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: RouteContext<"/api/demo-files/[bucket]/[...path]">) {
  if (!isDemoMode) return new NextResponse("Not found", { status: 404 });
  const { bucket, path } = await params;
  const key = path.join("/");
  if (bucket !== "media" && !verifyFileToken(`${bucket}/${key}`, new URL(request.url).searchParams.get("token"))) {
    return new NextResponse("Link expired", { status: 403 });
  }
  const file = demoFile(bucket, key);
  if (!file) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(new Uint8Array(file.body), {
    headers: { "Content-Type": file.type, "Cache-Control": bucket === "media" ? "public, max-age=3600" : "private, no-store" },
  });
}
