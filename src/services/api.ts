import type { HealthStatus, SearchSource, UserPreferences } from '../types/jarvis';

export async function fetchHealth(): Promise<HealthStatus> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) {
      return { ok: false, geminiConfigured: false, imageServiceConfigured: false };
    }
    return (await res.json()) as HealthStatus;
  } catch {
    return { ok: false, geminiConfigured: false, imageServiceConfigured: false };
  }
}

export interface StreamChatParams {
  messages: Array<{ role: 'user' | 'assistant'; text: string }>;
  memoryContext?: string;
  userPreferences?: Partial<UserPreferences>;
  isVoice?: boolean;
  signal?: AbortSignal;
  onDelta: (chunk: string) => void;
}

export async function streamJarvisChat(params: StreamChatParams): Promise<string> {
  const res = await fetch('/api/jarvis/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: params.signal,
    body: JSON.stringify({
      messages: params.messages,
      memoryContext: params.memoryContext ?? '',
      userPreferences: params.userPreferences,
      isVoice: Boolean(params.isVoice),
      stream: true,
    }),
  });

  if (!res.ok) {
    let errorMsg = `Error del servidor (${res.status}).`;
    try {
      const data = await res.json();
      if (data?.error) errorMsg = data.error;
    } catch {
      // Fallback error text
    }
    throw new Error(errorMsg);
  }

  if (!res.body) {
    throw new Error('La respuesta no contiene flujo de datos.');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let accumulated = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (payload === '[DONE]') return accumulated;

      try {
        const parsed = JSON.parse(payload) as { delta?: string; error?: string };
        if (parsed.error) {
          throw new Error(parsed.error);
        }
        if (parsed.delta) {
          accumulated += parsed.delta;
          params.onDelta(parsed.delta);
        }
      } catch (err) {
        if (err instanceof Error && err.message && !err.message.includes('JSON')) {
          throw err;
        }
      }
    }
  }

  return accumulated;
}

export async function runJarvisTool(
  tool: 'translate' | 'write' | 'ideas' | 'code' | 'summarize' | 'prompt_designer' | 'command',
  prompt: string,
  options?: Record<string, string | number>,
  signal?: AbortSignal
): Promise<string> {
  const res = await fetch('/api/jarvis/tool', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({ tool, prompt, options }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `No se pudo ejecutar la herramienta (${res.status}).`);
  }
  return String(data?.result ?? '');
}

export async function runJarvisSearch(
  query: string,
  signal?: AbortSignal
): Promise<{ answer: string; sources: SearchSource[] }> {
  const res = await fetch('/api/jarvis/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({ query }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `No se pudo completar la búsqueda (${res.status}).`);
  }
  return {
    answer: String(data?.answer ?? ''),
    sources: Array.isArray(data?.sources) ? data.sources : [],
  };
}
