import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Brain,
  FlaskConical,
  Home,
  Menu,
  MessageSquare,
  Mic,
  Sliders,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { ConfirmDialog } from './components/ConfirmDialog';
import { GESTURE_LABELS, useHandGestures } from './hooks/useHandGestures';
import { useShakeDetector } from './hooks/useShakeDetector';
import { useVoiceEngine } from './hooks/useVoiceEngine';
import { fetchHealth, streamJarvisChat } from './services/api';
import { createId, storage } from './services/storage';
import type {
  ChatMessage,
  Conversation,
  CoreState,
  GestureActionId,
  GestureConfig,
  GestureId,
  HealthStatus,
  LabEntry,
  NavSection,
  PendingConfirmation,
  QuickCommand,
  ShakeSettings,
  TaskItem,
  ToolId,
  UserPreferences,
  VoiceSettings,
} from './types/jarvis';
import { ChatView } from './views/ChatView';
import { ControlView } from './views/ControlView';
import { HomeView } from './views/HomeView';
import { LabView } from './views/LabView';
import { MemoryView } from './views/MemoryView';
import { ToolsView } from './views/ToolsView';
import { VoiceView } from './views/VoiceView';

const TOOL_ORDER: ToolId[] = [
  'calculator',
  'translator',
  'search',
  'writer',
  'ideas',
  'code',
  'summarizer',
  'image',
  'tasks',
  'converter',
];

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: typeof Home;
}> = [
  { id: 'home', label: 'Inicio', icon: Home },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'voice', label: 'Voz', icon: Mic },
  { id: 'tools', label: 'Herramientas', icon: Wrench },
  { id: 'lab', label: 'Laboratorio', icon: FlaskConical },
  { id: 'memory', label: 'Memoria', icon: Brain },
  { id: 'control', label: 'Control', icon: Sliders },
];

export default function App() {
  const [section, setSection] = useState<NavSection>('home');
  const [activeTool, setActiveTool] = useState<ToolId>('calculator');
  const [moreOpen, setMoreOpen] = useState(false);

  const [health, setHealth] = useState<HealthStatus>({
    ok: true,
    geminiConfigured: false,
    imageServiceConfigured: false,
  });

  // Persisted state
  const [preferences, setPreferences] = useState<UserPreferences>(() => storage.getPreferences());
  const [workContext, setWorkContext] = useState<string>(() => storage.getWorkContext());
  const [voiceSettings, setVoiceSettings] = useState<VoiceSettings>(() =>
    storage.getVoiceSettings()
  );
  const [shakeSettings, setShakeSettings] = useState<ShakeSettings>(() =>
    storage.getShakeSettings()
  );
  const [gestureConfig, setGestureConfig] = useState<GestureConfig>(() =>
    storage.getGestureConfig()
  );
  const [conversations, setConversations] = useState<Conversation[]>(() =>
    storage.getConversations()
  );
  const [activeConvId, setActiveConvId] = useState<string>(() => {
    const existing = storage.getConversations();
    return existing[0]?.id ?? createId('conv');
  });
  const [tasks, setTasks] = useState<TaskItem[]>(() => storage.getTasks());
  const [labLog, setLabLog] = useState<LabEntry[]>(() => storage.getLabLog());
  const [commands, setCommands] = useState<QuickCommand[]>(() => storage.getCommands());

  // Runtime interaction state
  const [isGenerating, setIsGenerating] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [chatError, setChatError] = useState<string | null>(null);
  const [lastVoiceUserText, setLastVoiceUserText] = useState('');
  const [lastVoiceReply, setLastVoiceReply] = useState('');
  const [wakeBanner, setWakeBanner] = useState<{ reason: string; visible: boolean } | null>(null);
  const [isWaking, setIsWaking] = useState(false);
  const [confirmation, setConfirmation] = useState<PendingConfirmation | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const wakeTimerRef = useRef<number>(0);
  const toastTimerRef = useRef<number>(0);
  const confirmationRef = useRef<PendingConfirmation | null>(null);
  confirmationRef.current = confirmation;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const addLabEntry = useCallback(
    (category: LabEntry['category'], title: string, detail: string) => {
      const entry: LabEntry = {
        id: createId('lab'),
        category,
        title,
        detail,
        timestamp: Date.now(),
      };
      setLabLog((prev) => {
        const next = [entry, ...prev].slice(0, 120);
        storage.saveLabLog(next);
        return next;
      });
    },
    []
  );

  // Check backend health once on load
  useEffect(() => {
    void fetchHealth().then(setHealth);
  }, []);

  // Voice Engine
  const voice = useVoiceEngine(voiceSettings);

  // Trigger Wake Experience ("Hola, estoy aquí. ¿En qué puedo ayudarte?")
  const triggerWake = useCallback(
    (reason: string) => {
      setIsWaking(true);
      setWakeBanner({ reason, visible: true });
      if (wakeTimerRef.current) window.clearTimeout(wakeTimerRef.current);
      wakeTimerRef.current = window.setTimeout(() => setIsWaking(false), 2600);
      addLabEntry(
        reason.toLowerCase().includes('sacudida') ? 'sensor' : 'gesto',
        'Activación de JARVIS',
        reason
      );
    },
    [addLabEntry]
  );

  // Real Shake to Wake
  const shake = useShakeDetector(shakeSettings, (peak) => {
    triggerWake(`Activado por sacudida (${peak.toFixed(1)} m/s²)`);
  });

  // Stop any active voice or streaming action
  const stopEverything = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setIsGenerating(false);
    setStreamingText('');
    voice.stopListening();
    voice.stopSpeaking();
  }, [voice]);

  // Execute a mapped gesture action
  const runGestureAction = useCallback(
    (action: GestureActionId, gestureLabel: string) => {
      switch (action) {
        case 'open_home':
          setSection('home');
          showToast(`Gesto «${gestureLabel}»: panel principal`);
          break;
        case 'pause_action':
          if (confirmationRef.current) {
            setConfirmation(null);
            showToast(`Gesto «${gestureLabel}»: acción cancelada`);
          } else {
            stopEverything();
            showToast(`Gesto «${gestureLabel}»: acción pausada`);
          }
          break;
        case 'confirm_action':
          if (confirmationRef.current) {
            const pending = confirmationRef.current;
            setConfirmation(null);
            pending.onConfirm();
            showToast(`Gesto «${gestureLabel}»: confirmado`);
          } else {
            showToast(`Gesto «${gestureLabel}»: no hay acciones pendientes`);
          }
          break;
        case 'next_tool': {
          setSection('tools');
          setActiveTool((curr) => {
            const idx = TOOL_ORDER.indexOf(curr);
            return TOOL_ORDER[(idx + 1) % TOOL_ORDER.length];
          });
          showToast(`Gesto «${gestureLabel}»: siguiente herramienta`);
          break;
        }
        case 'select_element': {
          const el = document.activeElement as HTMLElement | null;
          if (el && el !== document.body && typeof el.click === 'function') {
            el.click();
            showToast(`Gesto «${gestureLabel}»: elemento seleccionado`);
          } else {
            showToast(`Gesto «${gestureLabel}»: enfoca un elemento para seleccionarlo`);
          }
          break;
        }
        case 'show_greeting':
          triggerWake('Saludo detectado por cámara');
          break;
      }
    },
    [showToast, stopEverything, triggerWake]
  );

  // Real MediaPipe Hands gestures
  const handleGestureTriggered = useCallback(
    (gesture: GestureId) => {
      const meta = GESTURE_LABELS[gesture];
      addLabEntry('gesto', `Detectado: ${meta.label}`, meta.description);

      if (!gestureConfig.enabled) return;

      const action = gestureConfig.mappings[gesture];
      const mustConfirm =
        gestureConfig.requireConfirmation[gesture] &&
        action !== 'confirm_action' &&
        action !== 'pause_action';

      if (mustConfirm) {
        setConfirmation({
          id: createId('conf'),
          title: `Confirmar gesto: ${meta.label}`,
          description: `¿Deseas ejecutar la acción asignada (${meta.description})? Puedes confirmar con el botón o mostrando el pulgar arriba.`,
          confirmLabel: 'Ejecutar',
          source: 'MediaPipe Hands',
          onConfirm: () => runGestureAction(action, meta.label),
        });
        return;
      }

      runGestureAction(action, meta.label);
    },
    [addLabEntry, gestureConfig, runGestureAction]
  );

  const gestures = useHandGestures(gestureConfig, handleGestureTriggered);

  // Persist changes helpers
  const persistConversations = useCallback(
    (next: Conversation[]) => {
      setConversations(next);
      if (preferences.saveHistory) {
        storage.saveConversations(next);
      }
    },
    [preferences.saveHistory]
  );

  const handleSavePreferences = (next: UserPreferences) => {
    setPreferences(next);
    storage.savePreferences(next);
    if (!next.saveHistory) {
      storage.saveConversations([]);
    } else {
      storage.saveConversations(conversations);
    }
  };

  const handleSaveWorkContext = (ctx: string) => {
    setWorkContext(ctx);
    storage.saveWorkContext(ctx);
  };

  const handleUpdateVoiceSettings = (next: VoiceSettings) => {
    setVoiceSettings(next);
    storage.saveVoiceSettings(next);
  };

  const handleUpdateShakeSettings = (next: ShakeSettings) => {
    setShakeSettings(next);
    storage.saveShakeSettings(next);
  };

  const handleUpdateGestureConfig = (next: GestureConfig) => {
    setGestureConfig(next);
    storage.saveGestureConfig(next);
  };

  const handleChangeTasks = (next: TaskItem[]) => {
    setTasks(next);
    storage.saveTasks(next);
  };

  const handleChangeCommands = (next: QuickCommand[]) => {
    setCommands(next);
    storage.saveCommands(next);
  };

  // Send message to JARVIS Brain (shared by Chat, Home quick prompt, and Voice)
  const sendToJarvis = useCallback(
    async (text: string, options?: { viaVoice?: boolean; speakReply?: boolean }) => {
      const cleaned = text.trim();
      if (!cleaned) return;

      setChatError(null);
      if (options?.viaVoice) {
        setLastVoiceUserText(cleaned);
        setLastVoiceReply('');
      }

      const userMsg: ChatMessage = {
        id: createId('msg'),
        role: 'user',
        text: cleaned,
        timestamp: Date.now(),
        viaVoice: options?.viaVoice,
      };

      // Locate or create active conversation
      let baseConv = conversations.find((c) => c.id === activeConvId);
      let convList = conversations;
      if (!baseConv) {
        baseConv = {
          id: activeConvId,
          title: cleaned.slice(0, 48),
          createdAt: Date.now(),
          updatedAt: Date.now(),
          messages: [],
        };
        convList = [baseConv, ...conversations];
      }

      const updatedMessages = [...baseConv.messages, userMsg];
      const updatedConv: Conversation = {
        ...baseConv,
        title: baseConv.messages.length === 0 ? cleaned.slice(0, 48) : baseConv.title,
        updatedAt: Date.now(),
        messages: updatedMessages,
      };

      const nextList = [updatedConv, ...convList.filter((c) => c.id !== updatedConv.id)];
      persistConversations(nextList);

      // Start streaming from Gemini backend
      if (abortRef.current) abortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setIsGenerating(true);
      setStreamingText('');

      try {
        const reply = await streamJarvisChat({
          messages: updatedMessages
            .filter((m) => !m.error)
            .map((m) => ({ role: m.role, text: m.text })),
          memoryContext: preferences.injectMemory ? workContext : '',
          userPreferences: preferences.injectMemory ? preferences : undefined,
          isVoice: Boolean(options?.viaVoice),
          signal: controller.signal,
          onDelta: (_chunk) => {
            setStreamingText((prev) => prev + _chunk);
          },
        });

        const assistantText = reply.trim();
        if (assistantText) {
          const assistantMsg = {
            id: createId('msg'),
            role: 'assistant' as const,
            text: assistantText,
            timestamp: Date.now(),
            viaVoice: options?.viaVoice,
          };

          const finalConv: Conversation = {
            ...updatedConv,
            updatedAt: Date.now(),
            messages: [...updatedMessages, assistantMsg],
          };
          persistConversations([finalConv, ...convList.filter((c) => c.id !== finalConv.id)]);

          if (options?.viaVoice) {
            setLastVoiceReply(assistantText);
          }
          if (options?.speakReply && voiceSettings.autoSpeak) {
            voice.speak(assistantText);
          }
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') {
          return;
        }
        const message =
          err instanceof Error
            ? err.message
            : 'No se pudo obtener respuesta de JARVIS Brain.';
        setChatError(message);

        const errMsg = {
          id: createId('msg'),
          role: 'assistant' as const,
          text: message,
          timestamp: Date.now(),
          error: true,
        };
        const finalConv: Conversation = {
          ...updatedConv,
          updatedAt: Date.now(),
          messages: [...updatedMessages, errMsg],
        };
        persistConversations([finalConv, ...convList.filter((c) => c.id !== finalConv.id)]);
      } finally {
        setIsGenerating(false);
        setStreamingText('');
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    },
    [
      activeConvId,
      conversations,
      persistConversations,
      preferences,
      voice,
      voiceSettings.autoSpeak,
      workContext,
    ]
  );

  const handleNewConversation = () => {
    const id = createId('conv');
    setActiveConvId(id);
    setChatError(null);
    setSection('chat');
  };

  const handleDeleteConversation = (id: string) => {
    const next = conversations.filter((c) => c.id !== id);
    persistConversations(next);
    if (activeConvId === id) {
      setActiveConvId(next[0]?.id ?? createId('conv'));
    }
  };

  const handleRequestClearActive = () => {
    setConfirmation({
      id: createId('clear-conv'),
      title: 'Limpiar conversación actual',
      description: 'Se eliminarán todos los mensajes de esta conversación. Esta acción no se puede deshacer.',
      confirmLabel: 'Limpiar',
      source: 'JARVIS Texto',
      onConfirm: () => {
        const next = conversations.filter((c) => c.id !== activeConvId);
        persistConversations(next);
        setActiveConvId(createId('conv'));
        setChatError(null);
        showToast('Conversación eliminada');
      },
    });
  };

  const handleRequestClearAllData = () => {
    setConfirmation({
      id: createId('clear-all'),
      title: 'Eliminar toda la memoria local',
      description:
        'Se borrarán conversaciones, tareas, registro de laboratorio, comandos y preferencias guardadas en este navegador.',
      confirmLabel: 'Eliminar todo',
      source: 'JARVIS Memoria',
      onConfirm: () => {
        storage.clearAllData();
        setConversations([]);
        setActiveConvId(createId('conv'));
        setTasks([]);
        setLabLog([]);
        setWorkContext('');
        setPreferences(storage.getPreferences());
        setCommands(storage.getCommands());
        setShakeSettings(storage.getShakeSettings());
        setGestureConfig(storage.getGestureConfig());
        setVoiceSettings(storage.getVoiceSettings());
        showToast('Datos locales eliminados');
      },
    });
  };

  const handleStartVoiceFlow = useCallback(() => {
    setWakeBanner(null);
    setSection('voice');
    voice.startListening((transcript) => {
      addLabEntry('voz', 'Frase reconocida', transcript);
      void sendToJarvis(transcript, { viaVoice: true, speakReply: true });
    }, preferences.language || 'es-ES');
  }, [addLabEntry, preferences.language, sendToJarvis, voice]);

  const executeCommand = (cmd: QuickCommand) => {
    const run = () => {
      if (cmd.type === 'voice') {
        handleStartVoiceFlow();
      } else if (cmd.type === 'prompt') {
        setSection('chat');
        void sendToJarvis(cmd.target);
      } else if (cmd.type === 'tool') {
        const targetTool = TOOL_ORDER.includes(cmd.target as ToolId)
          ? (cmd.target as ToolId)
          : 'calculator';
        setActiveTool(targetTool);
        setSection('tools');
      } else if (cmd.type === 'navigate') {
        const validNav = NAV_ITEMS.map((n) => n.id);
        const dest = validNav.includes(cmd.target as NavSection)
          ? (cmd.target as NavSection)
          : 'home';
        setSection(dest);
      }
      addLabEntry('comando', `Ejecutado: ${cmd.label}`, `${cmd.type} → ${cmd.target}`);
    };

    if (cmd.sensitive) {
      setConfirmation({
        id: createId('cmd-conf'),
        title: `Confirmar acción: ${cmd.label}`,
        description: cmd.description || `¿Deseas ejecutar este comando (${cmd.target})?`,
        confirmLabel: 'Confirmar',
        source: 'JARVIS Control',
        onConfirm: run,
      });
    } else {
      run();
    }
  };

  // Determine holographic core state
  const coreState: CoreState = isWaking
    ? 'waking'
    : voice.isListening
      ? 'listening'
      : isGenerating
        ? 'thinking'
        : voice.isSpeaking
          ? 'speaking'
          : 'idle';

  const mobileTabs: Array<{ id: NavSection | 'more'; label: string; icon: typeof Home }> = [
    { id: 'home', label: 'Inicio', icon: Home },
    { id: 'chat', label: 'Chat', icon: MessageSquare },
    { id: 'voice', label: 'Voz', icon: Mic },
    { id: 'tools', label: 'Herramientas', icon: Wrench },
    { id: 'more', label: 'Más', icon: Menu },
  ];

  const pendingTasksCount = tasks.filter((t) => !t.done).length;

  return (
    <div className="min-h-dvh flex bg-[#030712] text-slate-100">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex flex-col w-[228px] shrink-0 border-r border-sky-400/14 bg-[#040a16]/90 backdrop-blur-xl sticky top-0 h-dvh">
        <div className="h-16 px-5 flex items-center border-b border-sky-400/12">
          <button
            type="button"
            onClick={() => setSection('home')}
            className="font-display text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            JARVIS <span className="text-cyan-400">AI</span>
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Navegación principal">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-cyan-500/14 text-cyan-200 border border-cyan-400/30'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50 border border-transparent'
                }`}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-sky-400/12 space-y-2">
          <button
            type="button"
            onClick={handleStartVoiceFlow}
            className="w-full min-h-[42px] px-3.5 rounded-xl bg-cyan-400 text-slate-950 font-semibold text-xs inline-flex items-center justify-center gap-2 hover:bg-cyan-300 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Mic className="w-4 h-4" />
            Hablar ahora
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Compact Mobile Top Header (52px) */}
        <header className="lg:hidden sticky top-0 z-30 h-[52px] px-4 flex items-center justify-between gap-4 bg-[#040a16]/90 backdrop-blur-lg border-b border-sky-400/14 pt-safe">
          <button
            type="button"
            onClick={() => setSection('home')}
            className="font-display text-base font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            JARVIS <span className="text-cyan-400">AI</span>
          </button>
          <button
            type="button"
            onClick={handleStartVoiceFlow}
            aria-label="Activar modo voz"
            className="min-h-[38px] px-3.5 rounded-xl bg-cyan-500/15 border border-cyan-400/35 text-cyan-200 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Mic className="w-3.5 h-3.5" />
            Voz
          </button>
        </header>

        {/* Main Scrollable Stage */}
        <main className="flex-1 pb-[72px] lg:pb-8 min-w-0">
          {section === 'home' && (
            <HomeView
              coreState={coreState}
              corePalette={preferences.corePalette}
              audioLevel={voice.audioLevel}
              userName={preferences.name}
              geminiConfigured={health.geminiConfigured}
              shakeEnabled={shakeSettings.enabled}
              cameraActive={gestures.cameraStatus === 'active'}
              recentTasksCount={pendingTasksCount}
              conversationsCount={conversations.length}
              onQuickPrompt={(prompt) => {
                setSection('chat');
                void sendToJarvis(prompt);
              }}
              onNavigate={setSection}
              onOpenTool={(tool) => {
                setActiveTool(tool);
                setSection('tools');
              }}
              onActivateVoice={handleStartVoiceFlow}
              onTriggerWakeTest={() => triggerWake('Prueba manual de activación')}
            />
          )}

          {section === 'chat' && (
            <ChatView
              conversations={conversations}
              activeConversationId={activeConvId}
              isGenerating={isGenerating}
              streamingText={streamingText}
              error={chatError}
              onSelectConversation={(id) => {
                setActiveConvId(id);
                setChatError(null);
              }}
              onNewConversation={handleNewConversation}
              onDeleteConversation={handleDeleteConversation}
              onRequestClearActive={handleRequestClearActive}
              onSendMessage={(msg) => void sendToJarvis(msg)}
              onStopGenerating={stopEverything}
              onSwitchToVoice={() => setSection('voice')}
              onSpeakMessage={(text) => voice.speak(text)}
            />
          )}

          {section === 'voice' && (
            <VoiceView
              coreState={coreState}
              corePalette={preferences.corePalette}
              audioLevel={voice.audioLevel}
              isListening={voice.isListening}
              isThinking={isGenerating}
              isSpeaking={voice.isSpeaking}
              interimTranscript={voice.interimTranscript}
              lastUserTranscript={lastVoiceUserText}
              lastAssistantReply={lastVoiceReply}
              error={voice.error || chatError}
              speechRecognitionSupported={voice.speechRecognitionSupported}
              speechSynthesisSupported={voice.speechSynthesisSupported}
              voices={voice.voices}
              voiceSettings={voiceSettings}
              onUpdateVoiceSettings={handleUpdateVoiceSettings}
              onStartListening={handleStartVoiceFlow}
              onStopListening={() => voice.stopListening()}
              onInterrupt={stopEverything}
              onReplayLast={() => {
                if (lastVoiceReply) voice.speak(lastVoiceReply);
              }}
              onSwitchToChat={() => setSection('chat')}
            />
          )}

          {section === 'tools' && (
            <ToolsView
              activeTool={activeTool}
              onSelectTool={setActiveTool}
              tasks={tasks}
              onChangeTasks={handleChangeTasks}
              onLogLab={(cat, title, detail) => addLabEntry(cat, title, detail)}
            />
          )}

          {section === 'lab' && (
            <LabView
              videoRef={gestures.videoRef}
              canvasRef={gestures.canvasRef}
              cameraStatus={gestures.cameraStatus}
              cameraError={gestures.error}
              detectedGesture={gestures.detectedGesture}
              handsCount={gestures.handsCount}
              lastTriggeredGesture={gestures.lastTriggered}
              onStartCamera={() => void gestures.startCamera()}
              onStopCamera={gestures.stopCamera}
              gestureConfig={gestureConfig}
              onUpdateGestureConfig={handleUpdateGestureConfig}
              shakeSettings={shakeSettings}
              onUpdateShakeSettings={handleUpdateShakeSettings}
              sensorStatus={shake.status}
              motionReading={shake.reading}
              lastPeak={shake.lastPeak}
              needsMotionPermission={shake.needsPermission && !shake.permissionGranted}
              onRequestMotionPermission={shake.requestPermission}
              onTriggerWakeTest={() => triggerWake('Prueba desde Laboratorio')}
              corePalette={preferences.corePalette}
              onChangeCorePalette={(corePalette) =>
                handleSavePreferences({ ...preferences, corePalette })
              }
              onTestVoice={(phrase) => {
                addLabEntry('voz', 'Prueba de síntesis', phrase);
                voice.speak(phrase);
              }}
              onStartMicTest={() => {
                voice.startListening((t) => {
                  addLabEntry('voz', 'Prueba de micrófono', t);
                  showToast(`Escuchado: ${t}`);
                }, preferences.language || 'es-ES');
              }}
              isListening={voice.isListening}
              isSpeaking={voice.isSpeaking}
              labLog={labLog}
              onAddLabEntry={addLabEntry}
              onClearLabLog={() => {
                setLabLog([]);
                storage.saveLabLog([]);
              }}
            />
          )}

          {section === 'memory' && (
            <MemoryView
              preferences={preferences}
              onSavePreferences={handleSavePreferences}
              workContext={workContext}
              onSaveWorkContext={handleSaveWorkContext}
              conversations={conversations}
              onOpenConversation={(id) => {
                setActiveConvId(id);
                setSection('chat');
              }}
              onDeleteConversation={handleDeleteConversation}
              onRequestClearAllData={handleRequestClearAllData}
            />
          )}

          {section === 'control' && (
            <ControlView
              shakeSettings={shakeSettings}
              onUpdateShakeSettings={handleUpdateShakeSettings}
              sensorStatus={shake.status}
              needsMotionPermission={shake.needsPermission && !shake.permissionGranted}
              onRequestMotionPermission={shake.requestPermission}
              onTriggerWakeTest={() => triggerWake('Prueba desde Control')}
              gestureConfig={gestureConfig}
              onUpdateGestureConfig={handleUpdateGestureConfig}
              onOpenLab={() => setSection('lab')}
              commands={commands}
              onChangeCommands={handleChangeCommands}
              onExecuteCommand={executeCommand}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (60px, thumb zone) */}
      <nav
        aria-label="Navegación móvil"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-[60px] grid grid-cols-5 items-center bg-[#040a16]/94 backdrop-blur-xl border-t border-sky-400/14 pb-safe"
      >
        {mobileTabs.map((tab) => {
          const Icon = tab.icon;
          const isMoreActive =
            tab.id === 'more' && (section === 'lab' || section === 'memory' || section === 'control');
          const active = tab.id === section || isMoreActive;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                if (tab.id === 'more') {
                  setMoreOpen(true);
                } else {
                  setSection(tab.id);
                  setMoreOpen(false);
                }
              }}
              className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                active ? 'text-cyan-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium tracking-tight leading-none whitespace-nowrap">
                {tab.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Mobile "Más" Bottom Sheet */}
      {moreOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex items-end bg-black/65 backdrop-blur-sm">
          <div className="w-full rounded-t-3xl jarvis-panel-strong p-5 pb-safe space-y-3 animate-wake-in">
            <div className="w-10 h-1 rounded-full bg-slate-700 mx-auto mb-2" />
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-50">Más secciones</h2>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Cerrar menú"
                className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2">
              {NAV_ITEMS.filter((n) => n.id === 'lab' || n.id === 'memory' || n.id === 'control').map(
                (item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSection(item.id);
                        setMoreOpen(false);
                      }}
                      className={`min-h-[52px] px-4 rounded-2xl flex items-center gap-3 text-sm font-medium text-left cursor-pointer ${
                        section === item.id
                          ? 'bg-cyan-500/18 border border-cyan-400/35 text-cyan-200'
                          : 'bg-[#061124] border border-sky-400/14 text-slate-200'
                      }`}
                    >
                      <Icon className="w-5 h-5 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                }
              )}
            </div>
          </div>
        </div>
      )}

      {/* Wake Notification Banner ("Hola, estoy aquí. ¿En qué puedo ayudarte?") */}
      {wakeBanner?.visible && (
        <div
          role="status"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-24px)] max-w-md rounded-2xl jarvis-panel-strong border-cyan-400/45 p-4 shadow-2xl shadow-cyan-950/60 animate-wake-in"
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 text-cyan-300" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-slate-50">
                Hola, estoy aquí. ¿En qué puedo ayudarte?
              </p>
              <p className="text-xs text-slate-400 mt-0.5">{wakeBanner.reason}</p>
              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleStartVoiceFlow}
                  className="min-h-[38px] px-3.5 rounded-xl bg-cyan-400 text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Mic className="w-3.5 h-3.5" />
                  Activar voz
                </button>
                <button
                  type="button"
                  onClick={() => setWakeBanner(null)}
                  className="min-h-[38px] px-3 rounded-xl text-xs text-slate-300 hover:bg-slate-800/70 cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Subtle Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-[76px] lg:bottom-6 right-4 z-40 rounded-xl px-4 py-2.5 jarvis-panel-strong border-cyan-400/35 text-xs text-cyan-100 shadow-lg animate-wake-in"
        >
          {toast}
        </div>
      )}

      {/* Global Confirmation Dialog */}
      <ConfirmDialog
        confirmation={confirmation}
        onCancel={() => setConfirmation(null)}
      />
    </div>
  );
}
