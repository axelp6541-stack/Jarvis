import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_TEXT = 'gemini-helium';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      message:
        'La clave de API de Gemini no es válida o no tiene permisos. Verifica la configuración en Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message:
        'Se alcanzó el límite de cuota de Gemini. Intenta nuevamente en unos momentos o revisa tu plan en Settings > Secrets.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      message: 'El modelo solicitado de Gemini no está disponible actualmente.',
    };
  }
  return {
    status: 500,
    message: `No se pudo completar la solicitud con Gemini: ${raw.slice(0, 240)}`,
  };
}

interface IncomingMessage {
  role: 'user' | 'assistant';
  text: string;
}

interface UserPrefs {
  name?: string;
  tone?: string;
  responseLength?: string;
}

function buildSystemInstruction(prefs?: UserPrefs, memoryContext?: string, isVoice?: boolean): string {
  const parts: string[] = [
    'Eres JARVIS AI, un asistente inteligente multimodal futurista, preciso, claro y servicial.',
    'Responde siempre en español salvo que el usuario te pida explícitamente otro idioma.',
    'Cuando te pidan código, entrega ejemplos limpios, funcionales y bien explicados.',
    'Cuando analices o expliques temas complejos, organiza la información con claridad y sin relleno innecesario.',
  ];

  if (prefs?.name && typeof prefs.name === 'string' && prefs.name.trim()) {
    parts.push(`Dirígete al usuario de forma natural. Su nombre preferido es: ${prefs.name.trim().slice(0, 80)}.`);
  }

  if (prefs?.tone) {
    const toneMap: Record<string, string> = {
      profesional: 'Mantén un tono profesional, directo y elegante.',
      cercano: 'Mantén un tono amable, cercano y natural.',
      tecnico: 'Mantén un tono técnico riguroso y orientado a ingeniería.',
      conciso: 'Sé sumamente directo y conciso.',
    };
    if (toneMap[prefs.tone]) parts.push(toneMap[prefs.tone]);
  }

  if (prefs?.responseLength) {
    const lengthMap: Record<string, string> = {
      breve: 'Procura responder en 1 a 3 párrafos cortos.',
      equilibrada: 'Ajusta la extensión al tema: ni muy breve ni excesiva.',
      detallada: 'Ofrece respuestas profundas y detalladas con pasos o ejemplos cuando aporten valor.',
    };
    if (lengthMap[prefs.responseLength]) parts.push(lengthMap[prefs.responseLength]);
  }

  if (isVoice) {
    parts.push(
      'Esta consulta proviene del modo voz. Responde de forma fluida y natural para lectura en voz alta, evitando tablas markdown o exceso de símbolos.'
    );
  }

  if (memoryContext && typeof memoryContext === 'string' && memoryContext.trim()) {
    parts.push(
      `Contexto de trabajo y memoria guardada por el usuario:\n${memoryContext.trim().slice(0, 2000)}`
    );
  }

  return parts.join('\n\n');
}

function sanitizeMessages(raw: unknown): IncomingMessage[] {
  if (!Array.isArray(raw)) return [];
  const clean: IncomingMessage[] = [];
  for (const item of raw.slice(-24)) {
    if (
      item &&
      typeof item === 'object' &&
      (item.role === 'user' || item.role === 'assistant') &&
      typeof item.text === 'string' &&
      item.text.trim().length > 0
    ) {
      clean.push({
        role: item.role,
        text: item.text.trim().slice(0, 8000),
      });
    }
  }
  return clean;
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));

// Health check (does not leak secrets)
app.get('/api/health', (_req: Request, res: Response) => {
  const configured = Boolean(getGeminiClient());
  res.json({
    ok: true,
    geminiConfigured: configured,
    model: MODEL_TEXT,
    imageServiceConfigured: false,
  });
});

// JARVIS BRAIN — Multi-turn chat (SSE streaming or JSON)
app.post('/api/jarvis/chat', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error:
        'La clave GEMINI_API_KEY no está configurada en el servidor. Añádela en Settings > Secrets para conectar JARVIS Brain.',
    });
    return;
  }

  const messages = sanitizeMessages(req.body?.messages);
  if (messages.length === 0 || messages[messages.length - 1].role !== 'user') {
    res.status(400).json({ error: 'Se requiere al menos un mensaje de usuario válido.' });
    return;
  }

  const prefs: UserPrefs | undefined =
    req.body?.userPreferences && typeof req.body.userPreferences === 'object'
      ? {
          name: typeof req.body.userPreferences.name === 'string' ? req.body.userPreferences.name : undefined,
          tone: typeof req.body.userPreferences.tone === 'string' ? req.body.userPreferences.tone : undefined,
          responseLength:
            typeof req.body.userPreferences.responseLength === 'string'
              ? req.body.userPreferences.responseLength
              : undefined,
        }
      : undefined;

  const memoryContext = typeof req.body?.memoryContext === 'string' ? req.body.memoryContext : '';
  const isVoice = Boolean(req.body?.isVoice);
  const wantStream = req.body?.stream !== false;
  const systemInstruction = buildSystemInstruction(prefs, memoryContext, isVoice);

  const interactionInput =
    messages.length === 1
      ? messages[0].text
      : messages.map((m) =>
          m.role === 'user'
            ? { type: 'user_input' as const, content: [{ type: 'text' as const, text: m.text }] }
            : { type: 'model_output' as const, content: [{ type: 'text' as const, text: m.text }] }
        );

  try {
    if (wantStream) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders();

      const stream = await ai.interactions.create({
        model: MODEL_TEXT,
        input: interactionInput,
        system_instruction: systemInstruction,
        stream: true,
        store: false,
      });

      let fullText = '';
      for await (const event of stream) {
        if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
          fullText += event.delta.text;
          res.write(`data: ${JSON.stringify({ delta: event.delta.text })}\n\n`);
        }
      }

      if (!fullText) {
        res.write(
          `data: ${JSON.stringify({ error: 'Gemini no devolvió texto para esta consulta.' })}\n\n`
        );
      }
      res.write('data: [DONE]\n\n');
      res.end();
      return;
    }

    const interaction = await ai.interactions.create({
      model: MODEL_TEXT,
      input: interactionInput,
      system_instruction: systemInstruction,
      store: false,
    });

    const reply = interaction.output_text?.trim() ?? '';
    if (!reply) {
      res.status(502).json({ error: 'Gemini no devolvió texto para esta consulta.' });
      return;
    }

    res.json({ reply });
  } catch (err) {
    const formatted = formatGeminiError(err);
    if (wantStream && res.headersSent) {
      res.write(`data: ${JSON.stringify({ error: formatted.message })}\n\n`);
      res.write('data: [DONE]\n\n');
      res.end();
    } else {
      res.status(formatted.status).json({ error: formatted.message });
    }
  }
});

// JARVIS TOOLS — Specialized text, code, translation, ideas, summarizer, prompt builder, command lab
type ToolKind =
  | 'translate'
  | 'write'
  | 'ideas'
  | 'code'
  | 'summarize'
  | 'prompt_designer'
  | 'command';

const TOOL_INSTRUCTIONS: Record<ToolKind, string> = {
  translate:
    'Eres un traductor profesional experto. Traduce el texto fielmente respetando tono, modismos y contexto. Devuelve solo la traducción seguida, si aporta valor, de una nota breve de matices.',
  write:
    'Eres un redactor profesional. Crea textos claros, bien estructurados, persuasivos y adaptados al formato y tono solicitados por el usuario en español.',
  ideas:
    'Eres un estratega creativo. Genera ideas concretas, originales y accionables organizadas con título claro y una breve explicación de por qué funcionan o cómo ejecutarlas.',
  code:
    'Eres un ingeniero de software senior. Ayuda a escribir, depurar, optimizar o explicar código con soluciones limpias, seguras y ejemplos claros en español.',
  summarize:
    'Eres un especialista en síntesis documental. Resume el texto entregado con: 1) Resumen ejecutivo, 2) Puntos clave, y 3) Acciones o conclusiones relevantes.',
  prompt_designer:
    'Eres un director de arte y especialista en prompts para generación de imágenes. A partir de la idea del usuario, redacta: 1) Un prompt detallado en inglés optimizado para motores de imagen, 2) Su descripción en español, 3) Recomendaciones de composición, iluminación, paleta y relación de aspecto.',
  command:
    'Eres el intérprete de comandos de JARVIS AI en modo laboratorio. Analiza el comando del usuario e indica qué intención detectas, qué parámetros extraes, si requeriría confirmación por seguridad y qué respuesta daría JARVIS.',
};

app.post('/api/jarvis/tool', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error:
        'La clave GEMINI_API_KEY no está configurada en el servidor. Añádela en Settings > Secrets para usar las herramientas de Gemini.',
    });
    return;
  }

  const tool = req.body?.tool as ToolKind;
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 12000) : '';
  const options = req.body?.options && typeof req.body.options === 'object' ? req.body.options : {};

  if (!tool || !(tool in TOOL_INSTRUCTIONS)) {
    res.status(400).json({ error: 'Herramienta no válida.' });
    return;
  }
  if (!prompt) {
    res.status(400).json({ error: 'Introduce un texto o solicitud para ejecutar la herramienta.' });
    return;
  }

  let composedPrompt = prompt;
  if (tool === 'translate') {
    const targetLang = typeof options.targetLang === 'string' ? options.targetLang.slice(0, 40) : 'Inglés';
    const sourceLang = typeof options.sourceLang === 'string' ? options.sourceLang.slice(0, 40) : 'Automático';
    composedPrompt = `Idioma de origen: ${sourceLang}\nIdioma de destino: ${targetLang}\n\nTexto a traducir:\n${prompt}`;
  } else if (tool === 'write') {
    const format = typeof options.format === 'string' ? options.format.slice(0, 50) : 'Texto general';
    const tone = typeof options.tone === 'string' ? options.tone.slice(0, 40) : 'Profesional';
    composedPrompt = `Formato: ${format}\nTono: ${tone}\n\nSolicitud:\n${prompt}`;
  } else if (tool === 'ideas') {
    const category = typeof options.category === 'string' ? options.category.slice(0, 50) : 'General';
    const count = Math.min(Math.max(Number(options.count) || 5, 3), 10);
    composedPrompt = `Categoría: ${category}\nCantidad de ideas: ${count}\n\nTema:\n${prompt}`;
  } else if (tool === 'code') {
    const language = typeof options.language === 'string' ? options.language.slice(0, 40) : 'TypeScript';
    const mode = typeof options.mode === 'string' ? options.mode.slice(0, 40) : 'Generar código';
    composedPrompt = `Lenguaje: ${language}\nTarea: ${mode}\n\nDetalle:\n${prompt}`;
  } else if (tool === 'summarize') {
    const detail = typeof options.detail === 'string' ? options.detail.slice(0, 40) : 'Ejecutivo';
    composedPrompt = `Nivel de detalle: ${detail}\n\nDocumento a resumir:\n${prompt}`;
  } else if (tool === 'prompt_designer') {
    const style = typeof options.style === 'string' ? options.style.slice(0, 60) : 'Cinematográfico futurista';
    const ratio = typeof options.ratio === 'string' ? options.ratio.slice(0, 12) : '16:9';
    composedPrompt = `Estilo visual: ${style}\nRelación de aspecto: ${ratio}\n\nIdea de imagen:\n${prompt}`;
  }

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_TEXT,
      input: composedPrompt,
      system_instruction: TOOL_INSTRUCTIONS[tool],
      store: false,
    });

    const output = interaction.output_text?.trim() ?? '';
    if (!output) {
      res.status(502).json({ error: 'Gemini no devolvió contenido para esta herramienta.' });
      return;
    }

    res.json({ result: output });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// JARVIS SEARCH — Google Search grounding with real url_citation sources
app.post('/api/jarvis/search', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error:
        'La clave GEMINI_API_KEY no está configurada en el servidor. Añádela en Settings > Secrets para usar el buscador web.',
    });
    return;
  }

  const query = typeof req.body?.query === 'string' ? req.body.query.trim().slice(0, 1000) : '';
  if (!query) {
    res.status(400).json({ error: 'Escribe una consulta para buscar en la web.' });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_TEXT,
      input: query,
      system_instruction:
        'Eres el buscador web de JARVIS AI. Responde en español de forma clara, verificable y concisa basándote en los resultados de búsqueda.',
      tools: [{ type: 'google_search' }],
      store: false,
    });

    const answer = interaction.output_text?.trim() ?? '';
    const sourceMap = new Map<string, { url: string; title?: string }>();

    for (const step of interaction.steps ?? []) {
      if (step.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block.type === 'text') {
            for (const ann of block.annotations ?? []) {
              if (ann.type === 'url_citation' && ann.url) {
                try {
                  const parsed = new URL(ann.url);
                  if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
                    if (!sourceMap.has(ann.url)) {
                      sourceMap.set(ann.url, { url: ann.url, title: ann.title });
                    }
                  }
                } catch {
                  // Ignore malformed URLs from annotations
                }
              }
            }
          }
        }
      }
    }

    res.json({
      answer: answer || 'No se encontraron resultados concluyentes para esta consulta.',
      sources: Array.from(sourceMap.values()),
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// Explicit endpoint status for image generation service
app.post('/api/jarvis/image', (_req: Request, res: Response) => {
  res.status(501).json({
    error:
      'La generación directa de imágenes requiere activar un modelo de imagen compatible con facturación habilitada. Mientras tanto, puedes usar el Generador de Prompts Visuales con Gemini.',
  });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`JARVIS AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start JARVIS AI server:', err);
  process.exit(1);
});
