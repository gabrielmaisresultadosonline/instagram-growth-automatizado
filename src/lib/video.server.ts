import { spawn } from "node:child_process";
import { mkdir, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { getSetting, setSetting } from "./db.server";

export type VideoSource = { height: number; url: string };
export type SiteVideo = { sources: VideoSource[]; poster: string | null; version: string };
export type VideoJob = {
  status: "idle" | "processing" | "failed";
  error?: string;
  startedAt?: string;
};
type VideoSetting = { current: SiteVideo | null; job: VideoJob };

export function mediaDir(): string {
  return process.env["MEDIA_DIR"] ?? path.join(tmpdir(), "acessar-media");
}

export async function ensureMediaDir(): Promise<string> {
  const dir = mediaDir();
  await mkdir(dir, { recursive: true });
  return dir;
}

export async function getVideoSetting(): Promise<VideoSetting> {
  return (await getSetting<VideoSetting>("video")) ?? { current: null, job: { status: "idle" } };
}

function ffmpeg(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args]);
    let stderr = "";
    child.stderr.on("data", (chunk: Buffer) => {
      stderr = (stderr + chunk.toString()).slice(-2000);
    });
    child.on("error", reject);
    child.on("close", (code) =>
      code === 0 ? resolve() : reject(new Error(stderr.trim() || `ffmpeg saiu com código ${code}`)),
    );
  });
}

const RENDITIONS = [
  { height: 720, crf: "24", maxrate: "2200k", bufsize: "4400k", audio: "128k" },
  { height: 480, crf: "27", maxrate: "900k", bufsize: "1800k", audio: "96k" },
] as const;

/**
 * Converte o arquivo enviado em versões leves (720p e 480p) que começam a tocar
 * antes de terminar de baixar. O vídeo atual continua no ar até a conversão acabar.
 */
export async function transcodeUpload(inputPath: string): Promise<void> {
  const dir = await ensureMediaDir();
  const version = Date.now().toString(36);
  const previous = await getVideoSetting();
  await setSetting("video", {
    current: previous.current,
    job: { status: "processing", startedAt: new Date().toISOString() },
  } satisfies VideoSetting);

  try {
    const sources: VideoSource[] = [];
    for (const r of RENDITIONS) {
      const file = `video-${version}-${r.height}.mp4`;
      await ffmpeg([
        "-i", inputPath,
        "-vf", `scale=-2:'min(${r.height},ih)'`,
        "-c:v", "libx264", "-preset", "veryfast", "-profile:v", "main", "-pix_fmt", "yuv420p",
        "-crf", r.crf, "-maxrate", r.maxrate, "-bufsize", r.bufsize,
        "-c:a", "aac", "-b:a", r.audio, "-ac", "2",
        "-movflags", "+faststart",
        path.join(dir, file),
      ]);
      sources.push({ height: r.height, url: `/media/${file}` });
    }
    const posterFile = `video-${version}-poster.jpg`;
    let poster: string | null = `/media/${posterFile}`;
    try {
      await ffmpeg([
        "-i", inputPath, "-frames:v", "1", "-vf", "scale=-2:'min(720,ih)'", "-q:v", "4",
        path.join(dir, posterFile),
      ]);
    } catch {
      poster = null;
    }

    await setSetting("video", {
      current: { sources, poster, version },
      job: { status: "idle" },
    } satisfies VideoSetting);

    // Remove as versões antigas e o arquivo original.
    for (const name of await readdir(dir)) {
      if (!name.startsWith(`video-${version}-`)) await rm(path.join(dir, name), { force: true });
    }
  } catch (error) {
    console.error("[video] falha na conversão", error);
    await rm(inputPath, { force: true });
    await setSetting("video", {
      current: previous.current,
      job: {
        status: "failed",
        error: "Não foi possível converter este arquivo. Envie um vídeo MP4 válido.",
      },
    } satisfies VideoSetting);
  }
}
