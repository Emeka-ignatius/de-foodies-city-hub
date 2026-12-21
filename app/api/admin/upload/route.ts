import { NextRequest, NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { auth } from "../../../../auth";

export const dynamic = "force-dynamic";

// Vercel functions accept ~4.5MB request bodies, so keep photos under that.
const MAX_BYTES = 4 * 1024 * 1024;

/** Checks the file's real signature, not just the type the browser claims. */
function detectImage(bytes: Uint8Array): { ext: string; type: string } | null {
  const is = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (is(0xff, 0xd8, 0xff)) return { ext: "jpg", type: "image/jpeg" };
  if (is(0x89, 0x50, 0x4e, 0x47)) return { ext: "png", type: "image/png" };
  if (is(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) {
    return { ext: "webp", type: "image/webp" };
  }
  return null;
}

/** Dish photo upload (ADMIN / SYSTEM_ADMIN). Returns the public URL to store on the dish. */
export async function POST(req: NextRequest) {
  const role = (await auth())?.user?.role;
  if (role !== "ADMIN" && role !== "SYSTEM_ADMIN") {
    return NextResponse.json({ error: "Only admins can upload photos." }, { status: 403 });
  }
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json({ error: "Photo uploads aren't set up yet (BLOB_READ_WRITE_TOKEN is missing)." }, { status: 503 });
  }

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a photo to upload." }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "That photo is too big. Keep it under 4MB." }, { status: 413 });

  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = detectImage(bytes);
  if (!kind) return NextResponse.json({ error: "Please upload a JPG, PNG or WebP photo." }, { status: 415 });

  try {
    const blob = await put(`dishes/photo.${kind.ext}`, Buffer.from(bytes), {
      access: "public",
      addRandomSuffix: true,
      contentType: kind.type,
    });
    return NextResponse.json({ url: blob.url });
  } catch (err) {
    // Admin-only route, so the storage error is safe to show and saves a trip to the logs.
    console.error("[upload] Vercel Blob rejected the photo:", err);
    const reason = err instanceof Error ? err.message : "unknown error";
    return NextResponse.json({ error: `Photo storage refused the upload: ${reason}` }, { status: 502 });
  }
}
