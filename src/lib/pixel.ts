// ID público do Pixel do Facebook (o token da API de Conversões fica só no servidor).
export const META_PIXEL_ID = "1676477657284024";

type Fbq = (...args: unknown[]) => void;

/** Dispara um evento do Pixel no navegador; não faz nada se o Pixel não carregou. */
export function trackPixel(event: string, params?: Record<string, unknown>, eventId?: string) {
  if (typeof window === "undefined") return;
  const fbq = (window as Window & { fbq?: Fbq }).fbq;
  if (!fbq) return;
  if (eventId) fbq("track", event, params ?? {}, { eventID: eventId });
  else fbq("track", event, params ?? {});
}
