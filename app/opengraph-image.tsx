import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

/**
 * The preview card shown when the site is shared on WhatsApp, X, Facebook, LinkedIn and iMessage, and used by Google
 * Discover. Most first orders in Nigeria come through a shared WhatsApp link, so this card is a sales asset.
 */
export const alt = "De-Foodies City Hub: Nigerian food delivery in Lagos";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage() {
  const logo = await readFile(join(process.cwd(), "public/assets/de-foodies-logo-trimmed.png"));
  const logoSrc = `data:image/png;base64,${logo.toString("base64")}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "radial-gradient(circle at 50% 35%, #7A1E1C 0%, #590202 55%, #2D0101 100%)",
          color: "#FBEFE6",
          fontFamily: "sans-serif",
          padding: 64,
        }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoSrc} width={520} height={235} alt="" />
        <div style={{ marginTop: 40, fontSize: 60, fontWeight: 900, letterSpacing: -1, textAlign: "center" }}>
          Authentic Nigerian Food, Delivered Fresh
        </div>
        <div style={{ marginTop: 20, fontSize: 30, color: "#E2C3B5", textAlign: "center" }}>
          Jollof · Fried Rice · Chicken · Turkey · Soups · Lagos
        </div>
        <div
          style={{
            marginTop: 36,
            padding: "14px 32px",
            borderRadius: 999,
            background: "#F29F05",
            color: "#2A0505",
            fontSize: 28,
            fontWeight: 800,
          }}>
          Order online · Track live
        </div>
      </div>
    ),
    size
  );
}
