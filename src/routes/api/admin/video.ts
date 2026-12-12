import { createWriteStream } from "node:fs";
import { rm } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

import { createFileRoute } from "@tanstack/react-router";

import { currentAdmin } from "@/lib/session.server";
import { ensureMediaDir, getVideoSetting, transcodeUpload } from "@/lib/video.server";

const MAX_BYTES = 2 * 1024 * 1024 * 1024;

// Recebe o MP4 como corpo da requisição e grava direto no disco, sem carregar
// o arquivo na memória. A conversão segue em segundo plano.
export const Route = createFileRoute("/api/admin/video")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!(await currentAdmin())) return new Response("Unauthorized", { status: 401 });

        // O cookie é SameSite=None (necessário na pré-visualização), então a origem é conferida aqui.
        const origin = request.headers.get("origin");
        const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
        if (!origin || !host || new URL(origin).host !== host) {
          return new Response("Forbidden", { status: 403 });
        }
        if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES) {
          return Response.json({ error: "Arquivo maior que 2 GB." }, { status: 413 });
        }
        if (!request.body) return Response.json({ error: "Arquivo vazio." }, { status: 400 });
        if ((await getVideoSetting()).job.status === "processing") {
          return Response.json({ error: "Já existe um vídeo sendo convertido." }, { status: 409 });
        }

        const dir = await ensureMediaDir();
        const uploadPath = path.join(dir, `upload-${Date.now()}.tmp`);
        try {
          await pipeline(
            Readable.fromWeb(request.body as Parameters<typeof Readable.fromWeb>[0]),
            createWriteStream(uploadPath),
          );
        } catch (error) {
          console.error("[video] falha no envio", error);
          await rm(uploadPath, { force: true });
          return Response.json({ error: "O envio foi interrompido." }, { status: 400 });
        }

        void transcodeUpload(uploadPath);
        return Response.json({ ok: true });
      },
    },
  },
});
