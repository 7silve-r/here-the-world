import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

export default function setup() {
  const folder = fileURLToPath(new URL("../.e2e-media/", import.meta.url));
  mkdirSync(folder, { recursive: true });
  const result = spawnSync(process.env.FFMPEG || "ffmpeg", ["-hide_banner", "-loglevel", "error",
    "-f", "lavfi", "-i", "color=c=blue:s=32x32:r=1", "-t", "360", "-an", "-c:v", "libx264",
    "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-y", `${folder}/long-video.mp4`],
  { timeout: 30_000, encoding: "utf8" });
  if (result.status !== 0) throw new Error(`Cannot generate long-video fixture: ${result.error || result.stderr}`);
}
