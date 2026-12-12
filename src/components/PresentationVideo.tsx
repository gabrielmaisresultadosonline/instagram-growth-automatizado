import { Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type { SiteVideo } from "@/lib/video.server";

type NetworkInfo = { saveData?: boolean; effectiveType?: string };

function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * Vídeo de apresentação: roda sem som ao fundo até o visitante tocar no play.
 * Depois disso recomeça com som no máximo e só permite pausar ou reiniciar —
 * sem mudo, sem volume e sem avançar ou voltar pela barra.
 */
export function PresentationVideo({ video }: { video: SiteVideo }) {
  const ref = useRef<HTMLVideoElement>(null);
  const lastTime = useRef(0);
  const restarting = useRef(false);
  const [src, setSrc] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);

  // Escolhe a versão mais leve em telas pequenas ou internet lenta.
  useEffect(() => {
    const sorted = [...video.sources].sort((a, b) => a.height - b.height);
    const lowest = sorted[0];
    const highest = sorted[sorted.length - 1];
    if (!lowest || !highest) return;
    const conn = (navigator as Navigator & { connection?: NetworkInfo }).connection;
    const slow =
      conn?.saveData === true || ["slow-2g", "2g", "3g"].includes(conn?.effectiveType ?? "");
    setSrc(slow || window.innerWidth <= 640 ? lowest.url : highest.url);
  }, [video]);

  // Prévia silenciosa em loop.
  useEffect(() => {
    const v = ref.current;
    if (!v || !src || started) return;
    v.muted = true;
    v.loop = true;
    void v.play().catch(() => undefined);
  }, [src, started]);

  function restartWithSound() {
    const v = ref.current;
    if (!v) return;
    restarting.current = true;
    lastTime.current = 0;
    v.loop = false;
    v.muted = false;
    v.volume = 1;
    v.currentTime = 0;
    setStarted(true);
    setEnded(false);
    void v.play().catch(() => undefined);
  }

  function togglePause() {
    const v = ref.current;
    if (!v || !started || ended) return;
    if (v.paused) void v.play().catch(() => undefined);
    else v.pause();
  }

  const progress = duration > 0 ? Math.min(100, (time / duration) * 100) : 0;

  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="bg-brand rounded-[1.6rem] p-[3px] shadow-glow">
        <div className="relative aspect-video overflow-hidden rounded-[1.45rem] bg-background">
          <video
            ref={ref}
            {...(src ? { src } : {})}
            {...(video.poster ? { poster: video.poster } : {})}
            className="size-full object-contain"
            playsInline
            preload="metadata"
            disablePictureInPicture
            disableRemotePlayback
            controlsList="nodownload noplaybackrate nofullscreen"
            onContextMenu={(e) => e.preventDefault()}
            onClick={togglePause}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => {
              if (started) setEnded(true);
            }}
            onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
            onTimeUpdate={(e) => {
              const v = e.currentTarget;
              if (!started || v.seeking) return;
              lastTime.current = v.currentTime;
              setTime(v.currentTime);
            }}
            onSeeking={(e) => {
              const v = e.currentTarget;
              if (!started || restarting.current) return;
              // Qualquer tentativa de pular volta para o ponto em que estava.
              if (Math.abs(v.currentTime - lastTime.current) > 0.5) v.currentTime = lastTime.current;
            }}
            onSeeked={() => {
              restarting.current = false;
            }}
            onVolumeChange={(e) => {
              const v = e.currentTarget;
              if (started && (v.muted || v.volume < 1)) {
                v.muted = false;
                v.volume = 1;
              }
            }}
          />

          {!started && (
            <button
              type="button"
              onClick={restartWithSound}
              aria-label="Assistir ao vídeo com som"
              className="absolute inset-0 grid cursor-pointer place-items-center bg-background/35 transition hover:bg-background/20"
            >
              <span className="relative grid place-items-center">
                <span className="bg-brand animate-pulse-ring absolute size-24 rounded-full sm:size-32" />
                <span className="bg-brand relative grid size-24 place-items-center rounded-full shadow-glow sm:size-32">
                  <Play className="ml-1.5 size-10 fill-current sm:size-14" />
                </span>
              </span>
              <span className="absolute bottom-4 rounded-full bg-background/70 px-4 py-1.5 text-sm font-medium">
                Toque para assistir com som
              </span>
            </button>
          )}

          {started && ended && (
            <button
              type="button"
              onClick={restartWithSound}
              className="absolute inset-0 grid cursor-pointer place-items-center bg-background/60"
            >
              <span className="bg-brand inline-flex items-center gap-2 rounded-full px-6 py-3 font-semibold shadow-glow">
                <RotateCcw className="size-5" /> Assistir de novo
              </span>
            </button>
          )}
        </div>
      </div>

      {started && (
        <div className="mt-3 flex items-center gap-3">
          <button
            type="button"
            onClick={togglePause}
            disabled={ended}
            className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full bg-secondary px-4 text-sm font-medium hover:bg-accent disabled:opacity-50"
          >
            {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
            {playing ? "Pausar" : "Continuar"}
          </button>
          <div
            role="progressbar"
            aria-label="Andamento do vídeo"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress)}
            className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-secondary"
          >
            <div className="bg-brand h-full rounded-full" style={{ width: `${progress}%` }} />
          </div>
          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
            {formatTime(time)} / {formatTime(duration)}
          </span>
          <button
            type="button"
            onClick={restartWithSound}
            className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full bg-secondary px-4 text-sm font-medium hover:bg-accent"
          >
            <RotateCcw className="size-4" />
            <span className="hidden sm:inline">Reiniciar</span>
            <span className="sr-only sm:hidden">Reiniciar</span>
          </button>
        </div>
      )}
    </div>
  );
}
