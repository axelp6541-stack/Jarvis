import { useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Calculator,
  Check,
  CheckSquare,
  Code2,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  Image as ImageIcon,
  Languages,
  Lightbulb,
  Loader2,
  PenTool,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { runJarvisSearch, runJarvisTool } from '../services/api';
import { safeEvaluateMath } from '../utils/safeMath';
import { SafeMarkdown } from '../components/SafeMarkdown';
import { createId } from '../services/storage';
import type { SearchSource, TaskItem, ToolId } from '../types/jarvis';

interface ToolsViewProps {
  activeTool: ToolId;
  onSelectTool: (tool: ToolId) => void;
  tasks: TaskItem[];
  onChangeTasks: (next: TaskItem[]) => void;
  onLogLab: (category: 'sistema', title: string, detail: string) => void;
}

const TOOL_CATALOG: Array<{
  id: ToolId;
  label: string;
  subtitle: string;
  icon: typeof Calculator;
}> = [
  { id: 'calculator', label: 'Calculadora', subtitle: 'Local · Científica', icon: Calculator },
  { id: 'translator', label: 'Traductor', subtitle: 'Gemini', icon: Languages },
  { id: 'search', label: 'Buscador web', subtitle: 'Gemini + Citas', icon: Globe },
  { id: 'writer', label: 'Generador textos', subtitle: 'Gemini', icon: PenTool },
  { id: 'ideas', label: 'Generador ideas', subtitle: 'Gemini', icon: Lightbulb },
  { id: 'code', label: 'Programación', subtitle: 'Gemini', icon: Code2 },
  { id: 'summarizer', label: 'Resumidor', subtitle: 'Gemini · Archivos', icon: FileText },
  { id: 'image', label: 'Imágenes', subtitle: 'Prompts + Servicio', icon: ImageIcon },
  { id: 'tasks', label: 'Tareas', subtitle: 'Local · Persistente', icon: CheckSquare },
  { id: 'converter', label: 'Conversor', subtitle: 'Local · Unidades', icon: ArrowLeftRight },
];

type UnitCategory = 'longitud' | 'masa' | 'temperatura' | 'datos' | 'velocidad' | 'tiempo';

const UNIT_DEFS: Record<
  Exclude<UnitCategory, 'temperatura'>,
  { label: string; units: Record<string, { label: string; factor: number }> }
> = {
  longitud: {
    label: 'Longitud',
    units: {
      m: { label: 'Metros (m)', factor: 1 },
      km: { label: 'Kilómetros (km)', factor: 1000 },
      cm: { label: 'Centímetros (cm)', factor: 0.01 },
      mm: { label: 'Milímetros (mm)', factor: 0.001 },
      mi: { label: 'Millas (mi)', factor: 1609.344 },
      ft: { label: 'Pies (ft)', factor: 0.3048 },
      in: { label: 'Pulgadas (in)', factor: 0.0254 },
    },
  },
  masa: {
    label: 'Masa',
    units: {
      kg: { label: 'Kilogramos (kg)', factor: 1 },
      g: { label: 'Gramos (g)', factor: 0.001 },
      mg: { label: 'Miligramos (mg)', factor: 0.000001 },
      lb: { label: 'Libras (lb)', factor: 0.45359237 },
      oz: { label: 'Onzas (oz)', factor: 0.02834952 },
      t: { label: 'Toneladas (t)', factor: 1000 },
    },
  },
  datos: {
    label: 'Datos digitales',
    units: {
      B: { label: 'Bytes (B)', factor: 1 },
      KB: { label: 'Kilobytes (KB)', factor: 1024 },
      MB: { label: 'Megabytes (MB)', factor: 1024 ** 2 },
      GB: { label: 'Gigabytes (GB)', factor: 1024 ** 3 },
      TB: { label: 'Terabytes (TB)', factor: 1024 ** 4 },
    },
  },
  velocidad: {
    label: 'Velocidad',
    units: {
      mps: { label: 'm/s', factor: 1 },
      kmh: { label: 'km/h', factor: 1 / 3.6 },
      mph: { label: 'mph', factor: 0.44704 },
      kn: { label: 'Nudos (kn)', factor: 0.514444 },
    },
  },
  tiempo: {
    label: 'Tiempo',
    units: {
      s: { label: 'Segundos (s)', factor: 1 },
      min: { label: 'Minutos (min)', factor: 60 },
      h: { label: 'Horas (h)', factor: 3600 },
      d: { label: 'Días (d)', factor: 86400 },
      wk: { label: 'Semanas', factor: 604800 },
    },
  },
};

function convertTemperature(value: number, from: string, to: string): number {
  let c = value;
  if (from === 'F') c = ((value - 32) * 5) / 9;
  else if (from === 'K') c = value - 273.15;

  if (to === 'F') return (c * 9) / 5 + 32;
  if (to === 'K') return c + 273.15;
  return c;
}

export function ToolsView({
  activeTool,
  onSelectTool,
  tasks,
  onChangeTasks,
  onLogLab,
}: ToolsViewProps) {
  // Calculator state
  const [calcExpr, setCalcExpr] = useState('');
  const [calcResult, setCalcResult] = useState<string>('');
  const [calcError, setCalcError] = useState<string | null>(null);
  const [calcHistory, setCalcHistory] = useState<Array<{ expr: string; result: string }>>([]);

  // Shared Gemini tool output state
  const [loading, setLoading] = useState(false);
  const [toolError, setToolError] = useState<string | null>(null);
  const [toolOutputs, setToolOutputs] = useState<Partial<Record<ToolId, string>>>({});
  const [copiedTool, setCopiedTool] = useState<string | null>(null);

  // Translator
  const [transInput, setTransInput] = useState('');
  const [transSource, setTransSource] = useState('Automático');
  const [transTarget, setTransTarget] = useState('Inglés');

  // Web Search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchSources, setSearchSources] = useState<SearchSource[]>([]);

  // Writer
  const [writerPrompt, setWriterPrompt] = useState('');
  const [writerFormat, setWriterFormat] = useState('Correo profesional');
  const [writerTone, setWriterTone] = useState('Profesional');

  // Ideas
  const [ideasTopic, setIdeasTopic] = useState('');
  const [ideasCategory, setIdeasCategory] = useState('Tecnología y apps');
  const [ideasCount, setIdeasCount] = useState(5);

  // Code Helper
  const [codePrompt, setCodePrompt] = useState('');
  const [codeLang, setCodeLang] = useState('TypeScript');
  const [codeMode, setCodeMode] = useState('Generar código');

  // Summarizer
  const [summaryText, setSummaryText] = useState('');
  const [summaryDetail, setSummaryDetail] = useState('Ejecutivo');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Image Prompt Designer
  const [imgPrompt, setImgPrompt] = useState('');
  const [imgStyle, setImgStyle] = useState('Cinematográfico futurista');
  const [imgRatio, setImgRatio] = useState('16:9');

  // Tasks
  const [taskTitle, setTaskTitle] = useState('');
  const [taskNotes, setTaskNotes] = useState('');
  const [taskPriority, setTaskPriority] = useState<'alta' | 'media' | 'baja'>('media');
  const [taskFilter, setTaskFilter] = useState<'todas' | 'pendientes' | 'hechas'>('todas');

  // Converter
  const [unitCat, setUnitCat] = useState<UnitCategory>('longitud');
  const [unitVal, setUnitVal] = useState('1');
  const [unitFrom, setUnitFrom] = useState('km');
  const [unitTo, setUnitTo] = useState('m');

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTool(key);
      window.setTimeout(() => setCopiedTool(null), 1600);
    } catch {
      // Ignore
    }
  };

  const switchTool = (id: ToolId) => {
    setToolError(null);
    onSelectTool(id);
  };

  const executeCalc = () => {
    setCalcError(null);
    try {
      const value = safeEvaluateMath(calcExpr);
      const formatted = String(value);
      setCalcResult(formatted);
      setCalcHistory((prev) => [{ expr: calcExpr, result: formatted }, ...prev].slice(0, 8));
    } catch (err) {
      setCalcResult('');
      setCalcError(err instanceof Error ? err.message : 'Expresión inválida.');
    }
  };

  const executeAiTool = async (
    tool: 'translate' | 'write' | 'ideas' | 'code' | 'summarize' | 'prompt_designer',
    prompt: string,
    options?: Record<string, string | number>,
    storeAs: ToolId = activeTool
  ) => {
    if (!prompt.trim() || loading) return;
    setLoading(true);
    setToolError(null);
    try {
      const result = await runJarvisTool(tool, prompt, options);
      setToolOutputs((prev) => ({ ...prev, [storeAs]: result }));
      onLogLab('sistema', `Herramienta ${storeAs}`, 'Solicitud procesada con Gemini.');
    } catch (err) {
      setToolError(err instanceof Error ? err.message : 'Error al ejecutar la herramienta.');
    } finally {
      setLoading(false);
    }
  };

  const executeSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim() || loading) return;
    setLoading(true);
    setToolError(null);
    setSearchSources([]);
    try {
      const { answer, sources } = await runJarvisSearch(searchQuery.trim());
      setToolOutputs((prev) => ({ ...prev, search: answer }));
      setSearchSources(sources);
      onLogLab('sistema', 'Buscador web', `${sources.length} fuentes recuperadas.`);
    } catch (err) {
      setToolError(err instanceof Error ? err.message : 'No se pudo completar la búsqueda.');
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 300_000) {
      setToolError('El archivo supera el límite de 300 KB para lectura directa en el navegador.');
      return;
    }
    try {
      const content = await file.text();
      setSummaryText(content.slice(0, 12000));
      setToolError(null);
    } catch {
      setToolError('No se pudo leer el archivo seleccionado.');
    }
    e.target.value = '';
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = taskTitle.trim();
    if (!clean) return;
    const item: TaskItem = {
      id: createId('task'),
      title: clean,
      notes: taskNotes.trim(),
      priority: taskPriority,
      done: false,
      createdAt: Date.now(),
    };
    onChangeTasks([item, ...tasks]);
    setTaskTitle('');
    setTaskNotes('');
  };

  const filteredTasks = useMemo(() => {
    if (taskFilter === 'pendientes') return tasks.filter((t) => !t.done);
    if (taskFilter === 'hechas') return tasks.filter((t) => t.done);
    return tasks;
  }, [tasks, taskFilter]);

  const converterUnits = useMemo(() => {
    if (unitCat === 'temperatura') {
      return [
        { code: 'C', label: 'Celsius (°C)' },
        { code: 'F', label: 'Fahrenheit (°F)' },
        { code: 'K', label: 'Kelvin (K)' },
      ];
    }
    return Object.entries(UNIT_DEFS[unitCat].units).map(([code, def]) => ({
      code,
      label: def.label,
    }));
  }, [unitCat]);

  const convertedValue = useMemo(() => {
    const num = Number(unitVal);
    if (!Number.isFinite(num)) return '—';
    if (unitCat === 'temperatura') {
      return (Math.round(convertTemperature(num, unitFrom, unitTo) * 1e6) / 1e6).toLocaleString('es-ES', {
        maximumFractionDigits: 6,
      });
    }
    const defs = UNIT_DEFS[unitCat].units;
    const fFrom = defs[unitFrom]?.factor ?? 1;
    const fTo = defs[unitTo]?.factor ?? 1;
    const res = (num * fFrom) / fTo;
    return res.toLocaleString('es-ES', { maximumFractionDigits: 8 });
  }, [unitCat, unitFrom, unitTo, unitVal]);

  const handleCategoryChange = (cat: UnitCategory) => {
    setUnitCat(cat);
    if (cat === 'temperatura') {
      setUnitFrom('C');
      setUnitTo('F');
    } else {
      const codes = Object.keys(UNIT_DEFS[cat].units);
      setUnitFrom(codes[0]);
      setUnitTo(codes[1] ?? codes[0]);
    }
  };

  const renderOutputPanel = (toolId: ToolId) => {
    const out = toolOutputs[toolId];
    if (!out) return null;
    return (
      <div className="mt-5 rounded-2xl bg-[#040a18]/90 border border-cyan-400/20 p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-mono text-cyan-300">Resultado</span>
          <button
            type="button"
            onClick={() => handleCopy(toolId, out)}
            className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-cyan-200 cursor-pointer"
          >
            {copiedTool === toolId ? (
              <>
                <Check className="w-3.5 h-3.5 text-cyan-300" />
                <span className="text-cyan-300">Copiado</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copiar</span>
              </>
            )}
          </button>
        </div>
        <SafeMarkdown text={out} />
      </div>
    );
  };

  const currentMeta = TOOL_CATALOG.find((t) => t.id === activeTool) ?? TOOL_CATALOG[0];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-semibold text-slate-50">Herramientas</h1>
        <p className="text-sm text-slate-400 mt-1">
          Utilidades locales inmediatas y asistentes especializados conectados a Gemini
        </p>
      </div>

      {/* Tool Selector Grid / Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {TOOL_CATALOG.map((item) => {
          const Icon = item.icon;
          const active = item.id === activeTool;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => switchTool(item.id)}
              className={`min-h-[60px] rounded-xl px-3.5 py-2.5 text-left transition-colors flex items-center gap-3 cursor-pointer ${
                active
                  ? 'bg-cyan-500/16 border border-cyan-400/45 text-cyan-50'
                  : 'jarvis-panel text-slate-300 hover:border-sky-400/30 hover:text-slate-100'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-cyan-300' : 'text-slate-400'}`} />
              <div className="min-w-0">
                <p className="text-xs font-semibold truncate">{item.label}</p>
                <p className="text-[11px] text-slate-500 truncate">{item.subtitle}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Tool Workspace */}
      <section className="jarvis-panel rounded-2xl p-5 sm:p-7 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-sky-400/12">
          <h2 className="text-xl font-semibold text-slate-50">{currentMeta.label}</h2>
          <span className="text-xs font-mono text-slate-400">{currentMeta.subtitle}</span>
        </div>

        {toolError && (
          <div className="rounded-xl px-4 py-3 bg-rose-950/45 border border-rose-500/35 text-xs text-rose-200">
            {toolError}
          </div>
        )}

        {/* 1. CALCULATOR */}
        {activeTool === 'calculator' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-3">
              <div className="rounded-2xl bg-[#040a18] border border-sky-400/20 p-4 space-y-2">
                <input
                  type="text"
                  value={calcExpr}
                  onChange={(e) => setCalcExpr(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') executeCalc();
                  }}
                  placeholder="Ej: (125 * 4) + sqrt(144)"
                  aria-label="Expresión matemática"
                  className="w-full bg-transparent text-lg font-mono text-slate-100 placeholder:text-slate-600 focus:outline-none tabular-nums"
                />
                <div className="flex items-center justify-between pt-2 border-t border-sky-400/10">
                  <span className="text-xs text-slate-500">Resultado</span>
                  <span className="text-2xl font-mono font-semibold text-cyan-300 tabular-nums">
                    {calcResult || '0'}
                  </span>
                </div>
              </div>

              {calcError && <p className="text-xs text-rose-300">{calcError}</p>}

              <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
                {[
                  'sqrt(', '(', ')', '^', 'C',
                  '7', '8', '9', '/', 'DEL',
                  '4', '5', '6', '*', 'sin(',
                  '1', '2', '3', '-', 'cos(',
                  '0', '.', 'pi', '+', '=',
                ].map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      if (key === 'C') {
                        setCalcExpr('');
                        setCalcResult('');
                        setCalcError(null);
                      } else if (key === 'DEL') {
                        setCalcExpr((s) => s.slice(0, -1));
                      } else if (key === '=') {
                        executeCalc();
                      } else {
                        setCalcExpr((s) => s + key);
                      }
                    }}
                    className={`min-h-[46px] rounded-xl font-mono text-sm font-medium transition-colors cursor-pointer ${
                      key === '='
                        ? 'bg-cyan-400 text-slate-950 hover:bg-cyan-300 font-semibold'
                        : key === 'C' || key === 'DEL'
                          ? 'bg-slate-800/80 text-rose-200 hover:bg-slate-700'
                          : 'bg-slate-900/75 border border-sky-400/15 text-slate-100 hover:border-cyan-400/40'
                    }`}
                  >
                    {key}
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 space-y-2">
              <h3 className="text-sm font-medium text-slate-300">Historial reciente</h3>
              {calcHistory.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Realiza un cálculo para conservarlo aquí.
                </p>
              ) : (
                <div className="space-y-2">
                  {calcHistory.map((h, i) => (
                    <button
                      key={`${h.expr}-${i}`}
                      type="button"
                      onClick={() => {
                        setCalcExpr(h.expr);
                        setCalcResult(h.result);
                      }}
                      className="w-full text-left rounded-xl px-3.5 py-2.5 bg-[#040a18]/70 border border-sky-400/12 hover:border-cyan-400/35 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="font-mono text-xs text-slate-400 truncate">{h.expr}</span>
                      <span className="font-mono text-sm text-cyan-300 tabular-nums shrink-0">
                        = {h.result}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              <p className="text-[11px] text-slate-500 pt-2">
                Funciones admitidas: sqrt(), sin(), cos(), tan(), log(), ln(), abs(), pi, e.
              </p>
            </div>
          </div>
        )}

        {/* 2. TRANSLATOR */}
        {activeTool === 'translator' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1.5 text-xs text-slate-300">
                <span>Idioma de origen</span>
                <select
                  value={transSource}
                  onChange={(e) => setTransSource(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#040a18] border border-sky-400/20 text-sm text-slate-100"
                >
                  {['Automático', 'Español', 'Inglés', 'Francés', 'Alemán', 'Portugués', 'Italiano', 'Japonés'].map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1.5 text-xs text-slate-300">
                <span>Idioma de destino</span>
                <select
                  value={transTarget}
                  onChange={(e) => setTransTarget(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#040a18] border border-sky-400/20 text-sm text-slate-100"
                >
                  {['Inglés', 'Español', 'Francés', 'Alemán', 'Portugués', 'Italiano', 'Japonés', 'Chino simplificado'].map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </label>
            </div>
            <textarea
              rows={4}
              value={transInput}
              onChange={(e) => setTransInput(e.target.value)}
              placeholder="Escribe o pega el texto que deseas traducir..."
              className="w-full p-4 rounded-xl bg-[#040a18] border border-sky-400/20 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60"
            />
            <button
              type="button"
              disabled={loading || !transInput.trim()}
              onClick={() =>
                executeAiTool('translate', transInput, {
                  sourceLang: transSource,
                  targetLang: transTarget,
                })
              }
              className="min-h-[44px] px-5 rounded-xl bg-cyan-400 text-slate-950 font-semibold text-sm inline-flex items-center gap-2 hover:bg-cyan-300 disabled:opacity-45 cursor-pointer"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              Traducir
            </button>
            {renderOutputPanel('translator')}
          </div>
        )}

        {/* 3. WEB SEARCH */}
        {activeTool === 'search' && (
          <div className="space-y-4">
            <form onSubmit={executeSearch} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ej: Últimas novedades de Android y Jetpack Compose"
                className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#040a18] border border-sky-400/20 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60"
              />
              <button
                type="submit"
                disabled={loading || !searchQuery.trim()}
                className="min-h-[48px] px-5 rounded-xl bg-cyan-400 text-slate-950 font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-cyan-300 disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                Buscar en la web
              </button>
            </form>
            {renderOutputPanel('search')}
            {searchSources.length > 0 && (
              <div className="space-y-2 pt-1">
                <p className="text-xs font-medium text-slate-400">Fuentes citadas</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {searchSources.map((src) => (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-xl px-3.5 py-2.5 bg-[#040a18]/75 border border-sky-400/15 hover:border-cyan-400/40 flex items-center justify-between gap-2 text-xs text-cyan-200 transition-colors"
                    >
                      <span className="truncate">{src.title || src.url}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 4. TEXT WRITER */}
        {activeTool === 'writer' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1.5 text-xs text-slate-300">
                <span>Formato</span>
                <select
                  value={writerFormat}
                  onChange={(e) => setWriterFormat(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#040a18] border border-sky-400/20 text-sm text-slate-100"
                >
                  {['Correo profesional', 'Publicación breve', 'Artículo estructurado', 'Guion de video', 'Propuesta de proyecto'].map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1.5 text-xs text-slate-300">
                <span>Tono</span>
                <select
                  value={writerTone}
                  onChange={(e) => setWriterTone(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#040a18] border border-sky-400/20 text-sm text-slate-100"
                >
                  {['Profesional', 'Cercano', 'Persuasivo', 'Académico', 'Directo'].map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </label>
            </div>
            <textarea
              rows={4}
              value={writerPrompt}
              onChange={(e) => setWriterPrompt(e.target.value)}
              placeholder="Describe el texto que necesitas redactar y los puntos clave..."
              className="w-full p-4 rounded-xl bg-[#040a18] border border-sky-400/20 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60"
            />
            <button
              type="button"
              disabled={loading || !writerPrompt.trim()}
              onClick={() =>
                executeAiTool('write', writerPrompt, { format: writerFormat, tone: writerTone })
              }
              className="min-h-[44px] px-5 rounded-xl bg-cyan-400 text-slate-950 font-semibold text-sm inline-flex items-center gap-2 hover:bg-cyan-300 disabled:opacity-45 cursor-pointer"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              Generar texto
            </button>
            {renderOutputPanel('writer')}
          </div>
        )}

        {/* 5. IDEA GENERATOR */}
        {activeTool === 'ideas' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1.5 text-xs text-slate-300">
                <span>Categoría</span>
                <select
                  value={ideasCategory}
                  onChange={(e) => setIdeasCategory(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#040a18] border border-sky-400/20 text-sm text-slate-100"
                >
                  {['Tecnología y apps', 'Productividad', 'Negocio digital', 'Contenido creativo', 'Estudio y ciencia'].map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1.5 text-xs text-slate-300">
                <span>Cantidad de ideas ({ideasCount})</span>
                <input
                  type="range"
                  min={3}
                  max={10}
                  value={ideasCount}
                  onChange={(e) => setIdeasCount(Number(e.target.value))}
                  className="w-full accent-cyan-400 mt-3"
                />
              </label>
            </div>
            <input
              type="text"
              value={ideasTopic}
              onChange={(e) => setIdeasTopic(e.target.value)}
              placeholder="Ej: Funciones innovadoras para un asistente móvil con sensores"
              className="w-full min-h-[46px] px-4 rounded-xl bg-[#040a18] border border-sky-400/20 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60"
            />
            <button
              type="button"
              disabled={loading || !ideasTopic.trim()}
              onClick={() =>
                executeAiTool('ideas', ideasTopic, { category: ideasCategory, count: ideasCount })
              }
              className="min-h-[44px] px-5 rounded-xl bg-cyan-400 text-slate-950 font-semibold text-sm inline-flex items-center gap-2 hover:bg-cyan-300 disabled:opacity-45 cursor-pointer"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              Generar ideas
            </button>
            {renderOutputPanel('ideas')}
          </div>
        )}

        {/* 6. CODE ASSISTANT */}
        {activeTool === 'code' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1.5 text-xs text-slate-300">
                <span>Lenguaje</span>
                <select
                  value={codeLang}
                  onChange={(e) => setCodeLang(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#040a18] border border-sky-400/20 text-sm text-slate-100"
                >
                  {['TypeScript', 'JavaScript', 'Python', 'Kotlin', 'Java', 'HTML/CSS', 'SQL', 'Rust'].map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1.5 text-xs text-slate-300">
                <span>Objetivo</span>
                <select
                  value={codeMode}
                  onChange={(e) => setCodeMode(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#040a18] border border-sky-400/20 text-sm text-slate-100"
                >
                  {['Generar código', 'Depurar error', 'Explicar paso a paso', 'Optimizar y refactorizar', 'Escribir pruebas'].map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </label>
            </div>
            <textarea
              rows={5}
              value={codePrompt}
              onChange={(e) => setCodePrompt(e.target.value)}
              placeholder="Describe la función que necesitas o pega el fragmento de código a revisar..."
              className="w-full p-4 rounded-xl bg-[#040a18] border border-sky-400/20 text-sm font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60"
            />
            <button
              type="button"
              disabled={loading || !codePrompt.trim()}
              onClick={() =>
                executeAiTool('code', codePrompt, { language: codeLang, mode: codeMode })
              }
              className="min-h-[44px] px-5 rounded-xl bg-cyan-400 text-slate-950 font-semibold text-sm inline-flex items-center gap-2 hover:bg-cyan-300 disabled:opacity-45 cursor-pointer"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              Analizar con Gemini
            </button>
            {renderOutputPanel('code')}
          </div>
        )}

        {/* 7. DOCUMENT SUMMARIZER */}
        {activeTool === 'summarizer' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {(['Breve', 'Ejecutivo', 'Detallado'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setSummaryDetail(lvl)}
                    className={`min-h-[40px] px-3.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                      summaryDetail === lvl
                        ? 'bg-cyan-500/20 border border-cyan-400/40 text-cyan-200'
                        : 'border border-slate-700 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,.md,.json,.csv"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[40px] px-3.5 rounded-xl border border-slate-700 text-slate-200 hover:bg-slate-800/70 text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Cargar archivo (.txt, .md)
                </button>
              </div>
            </div>
            <textarea
              rows={6}
              value={summaryText}
              onChange={(e) => setSummaryText(e.target.value)}
              placeholder="Pega el texto del documento o carga un archivo de texto local..."
              className="w-full p-4 rounded-xl bg-[#040a18] border border-sky-400/20 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60"
            />
            <button
              type="button"
              disabled={loading || !summaryText.trim()}
              onClick={() =>
                executeAiTool('summarize', summaryText, { detail: summaryDetail })
              }
              className="min-h-[44px] px-5 rounded-xl bg-cyan-400 text-slate-950 font-semibold text-sm inline-flex items-center gap-2 hover:bg-cyan-300 disabled:opacity-45 cursor-pointer"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              Resumir documento
            </button>
            {renderOutputPanel('summarizer')}
          </div>
        )}

        {/* 8. IMAGE GENERATOR (honest state + real Gemini Prompt Designer) */}
        {activeTool === 'image' && (
          <div className="space-y-4">
            <div className="rounded-xl p-4 bg-amber-950/35 border border-amber-500/30 text-xs text-amber-100 leading-relaxed">
              <strong className="font-semibold">Estado del servicio:</strong> La generación directa de imágenes requiere activar un modelo de imagen compatible con facturación habilitada. Mientras tanto, puedes usar este <span className="text-cyan-200">Diseñador de Prompts Visuales con Gemini</span> para preparar descripciones listas para tu motor de imagen preferido.
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1.5 text-xs text-slate-300">
                <span>Estilo visual</span>
                <select
                  value={imgStyle}
                  onChange={(e) => setImgStyle(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#040a18] border border-sky-400/20 text-sm text-slate-100"
                >
                  {['Cinematográfico futurista', 'Fotografía editorial realista', 'Ilustración técnica isométrica', 'Arte conceptual minimalista', 'Diseño industrial 3D'].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1.5 text-xs text-slate-300">
                <span>Relación de aspecto</span>
                <select
                  value={imgRatio}
                  onChange={(e) => setImgRatio(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#040a18] border border-sky-400/20 text-sm text-slate-100"
                >
                  {['16:9', '1:1', '4:3', '9:16', '3:4'].map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </label>
            </div>
            <textarea
              rows={3}
              value={imgPrompt}
              onChange={(e) => setImgPrompt(e.target.value)}
              placeholder="Describe la escena o concepto visual que imaginas..."
              className="w-full p-4 rounded-xl bg-[#040a18] border border-sky-400/20 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60"
            />
            <button
              type="button"
              disabled={loading || !imgPrompt.trim()}
              onClick={() =>
                executeAiTool('prompt_designer', imgPrompt, { style: imgStyle, ratio: imgRatio })
              }
              className="min-h-[44px] px-5 rounded-xl bg-cyan-400 text-slate-950 font-semibold text-sm inline-flex items-center gap-2 hover:bg-cyan-300 disabled:opacity-45 cursor-pointer"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              Crear prompt optimizado
            </button>
            {renderOutputPanel('image')}
          </div>
        )}

        {/* 9. TASK MANAGER */}
        {activeTool === 'tasks' && (
          <div className="space-y-5">
            <form onSubmit={handleAddTask} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                type="text"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="Nueva tarea..."
                className="sm:col-span-5 min-h-[46px] px-4 rounded-xl bg-[#040a18] border border-sky-400/20 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60"
              />
              <input
                type="text"
                value={taskNotes}
                onChange={(e) => setTaskNotes(e.target.value)}
                placeholder="Notas (opcional)"
                className="sm:col-span-3 min-h-[46px] px-4 rounded-xl bg-[#040a18] border border-sky-400/20 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60"
              />
              <select
                value={taskPriority}
                onChange={(e) => setTaskPriority(e.target.value as 'alta' | 'media' | 'baja')}
                aria-label="Prioridad"
                className="sm:col-span-2 min-h-[46px] px-3 rounded-xl bg-[#040a18] border border-sky-400/20 text-sm text-slate-100"
              >
                <option value="alta">Alta</option>
                <option value="media">Media</option>
                <option value="baja">Baja</option>
              </select>
              <button
                type="submit"
                disabled={!taskTitle.trim()}
                className="sm:col-span-2 min-h-[46px] px-4 rounded-xl bg-cyan-400 text-slate-950 font-semibold text-sm inline-flex items-center justify-center gap-1.5 hover:bg-cyan-300 disabled:opacity-45 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Añadir
              </button>
            </form>

            <div className="flex items-center gap-2 text-xs">
              {(['todas', 'pendientes', 'hechas'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setTaskFilter(f)}
                  className={`min-h-[38px] px-3.5 rounded-xl font-medium capitalize transition-colors cursor-pointer ${
                    taskFilter === f
                      ? 'bg-cyan-500/18 border border-cyan-400/40 text-cyan-200'
                      : 'border border-slate-700 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {f}
                </button>
              ))}
              <span className="ml-auto text-slate-500 tabular-nums">
                {tasks.filter((t) => !t.done).length} pendientes
              </span>
            </div>

            {filteredTasks.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">
                No hay tareas en esta vista.
              </p>
            ) : (
              <div className="divide-y divide-sky-400/10 rounded-2xl border border-sky-400/14 overflow-hidden">
                {filteredTasks.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 bg-[#040a18]/65 hover:bg-[#071226]/70 transition-colors"
                  >
                    <label className="flex items-start gap-3 flex-1 min-w-0 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={t.done}
                        onChange={() =>
                          onChangeTasks(
                            tasks.map((item) =>
                              item.id === t.id ? { ...item, done: !item.done } : item
                            )
                          )
                        }
                        className="mt-1 w-4 h-4 accent-cyan-400 rounded shrink-0"
                      />
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-medium ${
                            t.done ? 'line-through text-slate-500' : 'text-slate-100'
                          }`}
                        >
                          {t.title}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Prioridad {t.priority}
                          {t.notes ? ` · ${t.notes}` : ''}
                        </p>
                      </div>
                    </label>
                    <button
                      type="button"
                      onClick={() => onChangeTasks(tasks.filter((item) => item.id !== t.id))}
                      aria-label="Eliminar tarea"
                      className="min-w-[38px] min-h-[38px] rounded-lg flex items-center justify-center text-slate-500 hover:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 10. UNIT CONVERTER */}
        {activeTool === 'converter' && (
          <div className="space-y-5">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['longitud', 'Longitud'],
                  ['masa', 'Masa'],
                  ['temperatura', 'Temperatura'],
                  ['datos', 'Datos'],
                  ['velocidad', 'Velocidad'],
                  ['tiempo', 'Tiempo'],
                ] as const
              ).map(([cat, label]) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => handleCategoryChange(cat)}
                  className={`min-h-[40px] px-3.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                    unitCat === cat
                      ? 'bg-cyan-500/20 border border-cyan-400/40 text-cyan-200'
                      : 'border border-slate-700 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              <label className="space-y-1.5 text-xs text-slate-300">
                <span>Valor</span>
                <input
                  type="number"
                  value={unitVal}
                  onChange={(e) => setUnitVal(e.target.value)}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#040a18] border border-sky-400/20 text-base font-mono text-slate-100 tabular-nums focus:outline-none focus:border-cyan-400/60"
                />
              </label>

              <label className="space-y-1.5 text-xs text-slate-300">
                <span>De</span>
                <select
                  value={unitFrom}
                  onChange={(e) => setUnitFrom(e.target.value)}
                  className="w-full min-h-[48px] px-3 rounded-xl bg-[#040a18] border border-sky-400/20 text-sm text-slate-100"
                >
                  {converterUnits.map((u) => (
                    <option key={u.code} value={u.code}>{u.label}</option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5 text-xs text-slate-300">
                <span>A</span>
                <select
                  value={unitTo}
                  onChange={(e) => setUnitTo(e.target.value)}
                  className="w-full min-h-[48px] px-3 rounded-xl bg-[#040a18] border border-sky-400/20 text-sm text-slate-100"
                >
                  {converterUnits.map((u) => (
                    <option key={u.code} value={u.code}>{u.label}</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="rounded-2xl bg-[#040a18] border border-cyan-400/20 p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs text-slate-400">Resultado convertido</p>
                <p className="text-3xl font-mono font-semibold text-cyan-300 mt-1 tabular-nums">
                  {convertedValue}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setUnitFrom(unitTo);
                  setUnitTo(unitFrom);
                }}
                className="min-h-[42px] px-4 rounded-xl border border-slate-700 text-slate-200 hover:bg-slate-800/70 text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                Invertir unidades
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
