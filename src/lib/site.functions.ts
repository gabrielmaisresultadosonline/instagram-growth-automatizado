import { createServerFn } from "@tanstack/react-start";

import { getVideoSetting, type SiteVideo } from "./video.server";

/** Vídeo de apresentação da página de vendas (null enquanto nenhum foi enviado). */
export const getSiteVideo = createServerFn({ method: "GET" }).handler(
  async (): Promise<SiteVideo | null> => {
    try {
      return (await getVideoSetting()).current;
    } catch (error) {
      console.error("[site] vídeo indisponível", error);
      return null;
    }
  },
);
