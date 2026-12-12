import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";

import { createFileRoute } from "@tanstack/react-router";

import { mediaDir } from "@/lib/video.server";

const TYPES: Record<string, string> = { ".mp4": "video/mp4", ".jpg": "image/jpeg" };

// Na VPS o nginx entrega /media direto do disco; esta rota cobre os demais ambientes.
export const Route = createFileRoute("/media/$")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const name = params._splat ?? "";
        const type = TYPES[path.extname(name)];
        if (!/^video-[a-z0-9]+-[a-z0-9]+\.(mp4|jpg)$/.test(name) || !type) {
          return new Response("Not found", { status: 404 });
        }
        const file = path.join(mediaDir(), name);
        const info = await stat(file).catch(() => null);
        if (!info) return new Response("Not found", { status: 404 });

        const headers: Record<string, string> = {
          "content-type": type,
          "accept-ranges": "bytes",
          "cache-control": "public, max-age=31536000, immutable",
        };
        const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
        if (range && (range[1] || range[2])) {
          const start = range[1] ? Number(range[1]) : Math.max(0, info.size - Number(range[2]));
          const end = range[1] && range[2] ? Math.min(Number(range[2]), info.size - 1) : info.size - 1;
          if (start > end || start >= info.size) {
            return new Response(null, {
              status: 416,
              headers: { "content-range": `bytes */${info.size}` },
            });
          }
          const body = Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream;
          return new Response(body, {
            status: 206,
            headers: {
              ...headers,
              "content-range": `bytes ${start}-${end}/${info.size}`,
              "content-length": String(end - start + 1),
            },
          });
        }
        const body = Readable.toWeb(createReadStream(file)) as ReadableStream;
        return new Response(body, { headers: { ...headers, "content-length": String(info.size) } });
      },
    },
  },
});
