import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import path from "node:path";

export const alt = "Gokarna Ride — scooter rental in Gokarna, Karnataka";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

async function heroDataUrl() {
  try {
    const buf = await readFile(path.join(process.cwd(), "public", "images", "hero", "gokarna-hero.jpg"));
    return `data:image/jpeg;base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

export default async function OpengraphImage() {
  const hero = await heroDataUrl();
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: "#0f4b3e", color: "#f6f3eb" }}>
        {hero && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={hero} alt="" width={1200} height={630} style={{ position: "absolute", inset: 0, width: 1200, height: 630, objectFit: "cover" }} />
        )}
        <div style={{ position: "absolute", inset: 0, display: "flex", background: "linear-gradient(90deg, rgba(15,75,62,0.96) 0%, rgba(15,75,62,0.82) 48%, rgba(15,75,62,0.25) 100%)" }} />
        <div style={{ position: "relative", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "64px 72px", width: "100%" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
            <svg width="72" height="72" viewBox="0 0 40 40">
              <rect width="40" height="40" rx="12" fill="#176b59" />
              <circle cx="27" cy="13" r="5" fill="#d5a36b" />
              <path d="M5 27c4-3 8-3 12 0s8 3 12 0 6-2 6-2v9H5z" fill="#f6f3eb" />
              <path d="M5 22c4-3 8-3 12 0s8 3 12 0 6-2 6-2" fill="none" stroke="#f6f3eb" strokeWidth="1.6" strokeLinecap="round" opacity="0.55" />
            </svg>
            <span style={{ fontSize: 40, fontWeight: 700, letterSpacing: -1 }}>Gokarna Ride</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", maxWidth: 760 }}>
            <span style={{ fontSize: 22, letterSpacing: 6, color: "#d5a36b", textTransform: "uppercase", fontWeight: 700 }}>Scooter rental in Gokarna</span>
            <span style={{ marginTop: 18, fontSize: 68, lineHeight: 1.04, fontWeight: 700, letterSpacing: -2 }}>Ride the Konkan coast on your own scooter</span>
            <span style={{ marginTop: 24, fontSize: 28, color: "rgba(246,243,235,0.8)" }}>Transparent quotes · Shop pickup or hotel delivery · Local ride guides</span>
          </div>
          <div style={{ display: "flex", gap: 14 }}>
            {["Om Beach", "Kudle", "Mirjan Fort", "Yana"].map((t) => (
              <span key={t} style={{ display: "flex", padding: "8px 18px", borderRadius: 999, border: "1.5px solid rgba(246,243,235,0.35)", fontSize: 22 }}>
                {t}
              </span>
            ))}
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
