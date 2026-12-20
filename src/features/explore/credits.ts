import "server-only";
import { cache } from "react";
import { readFile } from "node:fs/promises";
import path from "node:path";

export interface PhotoCredit {
  file: string;
  title: string;
  url: string;
  page: string;
  artist: string;
  license: string;
}

/** Attribution data for the bundled photos (public/images/credits.json). */
export const getPhotoCredits = cache(async (): Promise<PhotoCredit[]> => {
  try {
    const raw = await readFile(path.join(process.cwd(), "public", "images", "credits.json"), "utf8");
    const data = JSON.parse(raw) as unknown;
    if (!Array.isArray(data)) return [];
    return data.filter(
      (x): x is PhotoCredit => !!x && typeof x === "object" && typeof (x as PhotoCredit).file === "string" && typeof (x as PhotoCredit).artist === "string",
    );
  } catch {
    return [];
  }
});

/** "Photo: Artist, LICENCE, via Wikimedia Commons" for a bundled image path, if known. */
export async function creditLineFor(file: string | null | undefined): Promise<string | undefined> {
  if (!file) return undefined;
  const c = (await getPhotoCredits()).find((x) => x.file === file);
  return c ? `Photo: ${c.artist}, ${c.license}${c.page.includes("wikimedia.org") ? ", via Wikimedia Commons" : ""}` : undefined;
}

/** Human-readable title from a Commons "File:…" title. */
export function creditTitle(c: PhotoCredit) {
  return c.title.replace(/^File:/, "").replace(/\.(jpe?g|png|webp|gif)$/i, "");
}
