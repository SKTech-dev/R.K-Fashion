import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import data from './seed.json';
import type { Brand, Portfolio } from './model';

export const seed: Portfolio = data;

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      ...options,
      headers: { Accept: 'application/json', ...options.headers },
      credentials: 'same-origin',
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError('Could not reach the studio server. Please try again.', 0);
  }
  const isJson = response.headers.get('content-type')?.includes('application/json');
  if (!isJson) throw new ApiError('The studio API is unavailable. Start the full application server and try again.', response.status);
  const body = await response.json();
  if (!response.ok) throw new ApiError(body.error || 'Something went wrong. Please try again.', response.status);
  return body as T;
}

export function json(method: string, value: unknown): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) };
}

const PortfolioContext = createContext<{ data: Portfolio; loading: boolean; refresh: () => Promise<void>; setData: (portfolio: Portfolio) => void } | null>(null);

export function PortfolioProvider({ children }: { children: ReactNode }) {
  const initial = useMemo(() => {
    const hydrated = document.getElementById('portfolio-data')?.textContent;
    if (hydrated) {
      try { return JSON.parse(hydrated) as Portfolio; } catch { /* Fall back to the bundled editorial. */ }
    }
    return null;
  }, []);
  const [portfolio, setData] = useState<Portfolio>(() => initial ?? seed);
  const [loading, setLoading] = useState(!initial);
  const refresh = useCallback(async () => setData(await api<Portfolio>('/portfolio')), []);

  useEffect(() => {
    const controller = new AbortController();
    api<Portfolio>('/portfolio', { signal: controller.signal })
      .then(setData)
      .catch(() => undefined)
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  const value = useMemo(() => ({ data: portfolio, refresh, loading, setData }), [portfolio, refresh, loading]);
  return <PortfolioContext.Provider value={value}>{children}</PortfolioContext.Provider>;
}

export function usePortfolio() {
  const context = useContext(PortfolioContext);
  if (!context) throw new Error('PortfolioProvider is missing.');
  return context;
}

export function whatsApp(brand: Brand, message = `Hello ${brand.name}, I'd love to know more about your collections.`) {
  return `https://wa.me/${brand.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`;
}

export function facebookShare(url = window.location.href) {
  return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
}

export function formatIndex(number: number) {
  return String(number).padStart(2, '0');
}