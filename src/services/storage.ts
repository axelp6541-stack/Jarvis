import type {
  Conversation,
  GestureConfig,
  LabEntry,
  QuickCommand,
  ShakeSettings,
  TaskItem,
  UserPreferences,
  VoiceSettings,
} from '../types/jarvis';

const PREFIX = 'jarvis_v1_';

const KEYS = {
  conversations: `${PREFIX}conversations`,
  preferences: `${PREFIX}preferences`,
  workContext: `${PREFIX}work_context`,
  voice: `${PREFIX}voice`,
  shake: `${PREFIX}shake`,
  gestures: `${PREFIX}gestures`,
  tasks: `${PREFIX}tasks`,
  labLog: `${PREFIX}lab_log`,
  commands: `${PREFIX}commands`,
} as const;

export const DEFAULT_PREFERENCES: UserPreferences = {
  name: '',
  tone: 'profesional',
  responseLength: 'equilibrada',
  language: 'es-ES',
  corePalette: 'cyan',
  saveHistory: true,
  injectMemory: true,
};

export const DEFAULT_VOICE_SETTINGS: VoiceSettings = {
  voiceURI: '',
  volume: 0.9,
  rate: 1.0,
  autoSpeak: true,
};

export const DEFAULT_SHAKE_SETTINGS: ShakeSettings = {
  enabled: false,
  threshold: 15,
  cooldownMs: 3500,
};

export const DEFAULT_GESTURE_CONFIG: GestureConfig = {
  enabled: false,
  cooldownMs: 1800,
  minConfidence: 0.65,
  mappings: {
    open_palm: 'open_home',
    closed_fist: 'pause_action',
    thumbs_up: 'confirm_action',
    peace: 'next_tool',
    pointing: 'select_element',
    wave: 'show_greeting',
  },
  requireConfirmation: {
    open_palm: false,
    closed_fist: false,
    thumbs_up: false,
    peace: false,
    pointing: false,
    wave: false,
  },
};

export const DEFAULT_COMMANDS: QuickCommand[] = [
  {
    id: 'cmd-voice',
    label: 'Activar modo voz',
    description: 'Abre la interfaz vocal y comienza a escuchar.',
    type: 'voice',
    target: 'start',
    sensitive: false,
  },
  {
    id: 'cmd-daily-plan',
    label: 'Planificar mi día',
    description: 'Pide a JARVIS un esquema de prioridades para hoy.',
    type: 'prompt',
    target: 'Ayúdame a organizar mi jornada de hoy en 3 bloques de enfoque claro.',
    sensitive: false,
  },
  {
    id: 'cmd-code-review',
    label: 'Abrir asistente de código',
    description: 'Accede directamente a la herramienta de programación.',
    type: 'tool',
    target: 'code',
    sensitive: false,
  },
  {
    id: 'cmd-web-search',
    label: 'Búsqueda web verificada',
    description: 'Abre el buscador web con citas de fuentes reales.',
    type: 'tool',
    target: 'search',
    sensitive: false,
  },
  {
    id: 'cmd-clear-lab',
    label: 'Abrir Laboratorio',
    description: 'Accede a pruebas de cámara, sensores y comandos.',
    type: 'navigate',
    target: 'lab',
    sensitive: false,
  },
];

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJSON<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage quota full or unavailable in restricted browser context
  }
}

export const storage = {
  getConversations: (): Conversation[] => readJSON<Conversation[]>(KEYS.conversations, []),
  saveConversations: (items: Conversation[]) => writeJSON(KEYS.conversations, items),

  getPreferences: (): UserPreferences => ({
    ...DEFAULT_PREFERENCES,
    ...readJSON<Partial<UserPreferences>>(KEYS.preferences, {}),
  }),
  savePreferences: (prefs: UserPreferences) => writeJSON(KEYS.preferences, prefs),

  getWorkContext: (): string => readJSON<string>(KEYS.workContext, ''),
  saveWorkContext: (ctx: string) => writeJSON(KEYS.workContext, ctx),

  getVoiceSettings: (): VoiceSettings => ({
    ...DEFAULT_VOICE_SETTINGS,
    ...readJSON<Partial<VoiceSettings>>(KEYS.voice, {}),
  }),
  saveVoiceSettings: (settings: VoiceSettings) => writeJSON(KEYS.voice, settings),

  getShakeSettings: (): ShakeSettings => ({
    ...DEFAULT_SHAKE_SETTINGS,
    ...readJSON<Partial<ShakeSettings>>(KEYS.shake, {}),
  }),
  saveShakeSettings: (settings: ShakeSettings) => writeJSON(KEYS.shake, settings),

  getGestureConfig: (): GestureConfig => {
    const saved = readJSON<Partial<GestureConfig>>(KEYS.gestures, {});
    return {
      ...DEFAULT_GESTURE_CONFIG,
      ...saved,
      mappings: { ...DEFAULT_GESTURE_CONFIG.mappings, ...(saved.mappings ?? {}) },
      requireConfirmation: {
        ...DEFAULT_GESTURE_CONFIG.requireConfirmation,
        ...(saved.requireConfirmation ?? {}),
      },
    };
  },
  saveGestureConfig: (cfg: GestureConfig) => writeJSON(KEYS.gestures, cfg),

  getTasks: (): TaskItem[] => readJSON<TaskItem[]>(KEYS.tasks, []),
  saveTasks: (tasks: TaskItem[]) => writeJSON(KEYS.tasks, tasks),

  getLabLog: (): LabEntry[] => readJSON<LabEntry[]>(KEYS.labLog, []),
  saveLabLog: (entries: LabEntry[]) => writeJSON(KEYS.labLog, entries.slice(0, 120)),

  getCommands: (): QuickCommand[] => readJSON<QuickCommand[]>(KEYS.commands, DEFAULT_COMMANDS),
  saveCommands: (commands: QuickCommand[]) => writeJSON(KEYS.commands, commands),

  exportAllData: () => ({
    exportedAt: new Date().toISOString(),
    app: 'JARVIS AI',
    preferences: storage.getPreferences(),
    workContext: storage.getWorkContext(),
    conversations: storage.getConversations(),
    tasks: storage.getTasks(),
    commands: storage.getCommands(),
    labLog: storage.getLabLog(),
    shakeSettings: storage.getShakeSettings(),
    gestureConfig: storage.getGestureConfig(),
    voiceSettings: storage.getVoiceSettings(),
  }),

  clearAllData: () => {
    Object.values(KEYS).forEach((k) => {
      try {
        window.localStorage.removeItem(k);
      } catch {
        // Ignore storage errors
      }
    });
  },
};

export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}
