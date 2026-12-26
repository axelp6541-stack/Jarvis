export type NavSection =
  | 'home'
  | 'chat'
  | 'voice'
  | 'tools'
  | 'lab'
  | 'memory'
  | 'control';

export type CoreState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'waking';

export type CorePalette = 'cyan' | 'electric' | 'aurora' | 'cobalt';

export type ToolId =
  | 'calculator'
  | 'translator'
  | 'search'
  | 'writer'
  | 'ideas'
  | 'code'
  | 'summarizer'
  | 'image'
  | 'tasks'
  | 'converter';

export type GestureId =
  | 'open_palm'
  | 'closed_fist'
  | 'thumbs_up'
  | 'peace'
  | 'pointing'
  | 'wave';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: number;
  viaVoice?: boolean;
  error?: boolean;
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
}

export interface UserPreferences {
  name: string;
  tone: 'profesional' | 'cercano' | 'tecnico' | 'conciso';
  responseLength: 'breve' | 'equilibrada' | 'detallada';
  language: string;
  corePalette: CorePalette;
  saveHistory: boolean;
  injectMemory: boolean;
}

export interface VoiceSettings {
  voiceURI: string;
  volume: number;
  rate: number;
  autoSpeak: boolean;
}

export interface ShakeSettings {
  enabled: boolean;
  threshold: number; // m/s^2 delta threshold (8 - 30)
  cooldownMs: number; // ms between activations
}

export type GestureActionId =
  | 'open_home'
  | 'pause_action'
  | 'confirm_action'
  | 'next_tool'
  | 'select_element'
  | 'show_greeting';

export interface GestureConfig {
  enabled: boolean;
  cooldownMs: number;
  minConfidence: number;
  mappings: Record<GestureId, GestureActionId>;
  requireConfirmation: Record<GestureId, boolean>;
}

export interface TaskItem {
  id: string;
  title: string;
  notes: string;
  priority: 'alta' | 'media' | 'baja';
  done: boolean;
  createdAt: number;
}

export interface LabEntry {
  id: string;
  category: 'gesto' | 'sensor' | 'voz' | 'comando' | 'nucleo' | 'sistema';
  title: string;
  detail: string;
  timestamp: number;
}

export interface QuickCommand {
  id: string;
  label: string;
  description: string;
  type: 'navigate' | 'prompt' | 'voice' | 'tool';
  target: string;
  sensitive: boolean;
}

export interface PendingConfirmation {
  id: string;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
  source?: string;
}

export interface HealthStatus {
  ok: boolean;
  geminiConfigured: boolean;
  model?: string;
  imageServiceConfigured: boolean;
}

export interface SearchSource {
  url: string;
  title?: string;
}
