import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GraphicsPanelHandle } from './components/GraphicsPanel';
import { AuroraFrostPinesWallpaper } from './components/AuroraFrostPinesWallpaper';
import { AutumnHearthWallpaper } from './components/AutumnHearthWallpaper';
import {
  SwissDraftingGridWallpaper,
  SwissConstructSlicesWallpaper,
  SwissIndexLinesWallpaper,
} from './components/SwissWallpapers';
import {
  BrutalistBlackHoleWallpaper,
  BrutalistEarthWallpaper,
  BrutalistSolarSystemWallpaper,
  BrutalistStarsWallpaper,
} from './components/OutOfThisWorldWallpapers';
import { BlueprintIsometricWallpaper } from './components/BlueprintIsometricWallpaper';
import { ChampagneClockworkWallpaper } from './components/ChampagneClockworkWallpaper';
import { ChristmasWallpaper } from './components/ChristmasWallpaper';
import { ContourDriftWallpaper } from './components/ContourDriftWallpaper';
import { CrescentMashrabiyaWallpaper } from './components/CrescentMashrabiyaWallpaper';
import { DiwaliWallpaper } from './components/DiwaliWallpaper';
import { FlickeringGrid } from './components/FlickeringGrid';
import { GlassCellsWallpaper } from './components/GlassCellsWallpaper';
import { HarmonicRibbonsWallpaper } from './components/HarmonicRibbonsWallpaper';
import { LunarLanternsWallpaper } from './components/LunarLanternsWallpaper';
import { MenorahWallpaper } from './components/MenorahWallpaper';
import { ObsidianMeshWallpaper } from './components/ObsidianMeshWallpaper';
import { ShaderWallpaper } from './components/ShaderWallpaper';
import { RunPanel } from './components/RunPanel';
import {
  DEFAULT_WALLPAPERS,
  ExamplesMenu,
  SettingsMenu,
  type CustomWallpaper,
  type EditorFontSize,
  type EditorLineSpacing,
} from './components/SettingsMenu';
import { UnderstandPanel } from './components/UnderstandPanel';
import { WriteEditor, type EditorFeatureToggles } from './components/WriteEditor';
import type { LanguagePack, OutputChunk, RunStatus } from './language/LanguagePack';
import { formatPythonError } from './language/errorFormatter';
import type { ExampleProgram } from './examples';
import {
  EpisodeScorer,
  buildMechanicalDialogRow,
  computeEditSpan,
  downloadMissLogJson,
  formatTeacherExportCsv,
  logMiss,
  reportToMarkdownLog,
  replaceLineInCode,
  resolveStrictnessLevel,
  type ForgivingOutcome,
  type LineDiff,
  type RunScoreSummary,
  type StrictnessLevel,
  type TeacherExportRow,
} from './forgiving';
import type {
  AnalysisDeviation,
  CallFrameSnapshot,
  StepSnapshot,
  VariableSnapshot,
} from './workers/protocol';

type ThemePreference = 'light' | 'dark' | 'light dark';

interface EditorTab {
  id: string;
  name: string;
  code: string;
}

interface AppProps {
  pack: LanguagePack;
}

const THEME_STORAGE_KEY = 'arche-color-scheme';
const SESSION_STORAGE_KEY = 'arche-session-v1';
const WALLPAPER_STORAGE_KEY = 'arche-wallpaper-id';
const CUSTOM_WALLPAPER_STORAGE_KEY = 'arche-wallpaper-custom';
const ANALYSIS_DEBOUNCE_MS = 300;
const AUTOSAVE_DEBOUNCE_MS = 400;

interface SavedSession {
  tabs: EditorTab[];
  activeTabId: string;
  nextTabCounter: number;
}

function readSavedSession(pack: LanguagePack): SavedSession {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedSession>;
      if (
        Array.isArray(parsed.tabs) &&
        parsed.tabs.length > 0 &&
        parsed.tabs.every((t) => typeof t?.id === 'string' && typeof t?.name === 'string' && typeof t?.code === 'string')
      ) {
        const tabs = parsed.tabs.map((t, idx) => {
          if (idx !== 0) return t;
          const isOldDefault =
            t.code.trim() === '' ||
            t.code === 'name = input("Your name: ")\nprnt("Hello " + name)';
          return {
            ...t,
            name: pack.defaultFileName,
            code: isOldDefault ? pack.defaultCode : t.code,
          };
        });
        const activeId =
          typeof parsed.activeTabId === 'string' &&
          tabs.some((t) => t.id === parsed.activeTabId)
            ? parsed.activeTabId
            : tabs[0].id;
        const counter =
          typeof parsed.nextTabCounter === 'number' && parsed.nextTabCounter > 1
            ? parsed.nextTabCounter
            : tabs.length + 1;
        return { tabs, activeTabId: activeId, nextTabCounter: counter };
      }
    }
  } catch {
    // Ignore malformed or blocked storage.
  }

  return {
    tabs: [
      {
        id: 'tab-1',
        name: pack.defaultFileName,
        code: pack.defaultCode,
      },
    ],
    activeTabId: 'tab-1',
    nextTabCounter: 2,
  };
}

function readInitialTheme(): ThemePreference {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light dark') {
      return saved;
    }
  } catch {
    // Ignore storage read failures in restricted contexts.
  }
  return 'dark';
}

function resolveEffectiveTheme(pref: ThemePreference): 'light' | 'dark' {
  if (pref === 'light dark') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return pref;
}

function applyThemeToDocument(pref: ThemePreference): void {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) {
    meta.content = pref;
  }
  document.documentElement.dataset.theme = resolveEffectiveTheme(pref);
}

export function App({ pack }: AppProps) {
  const initialSession = useMemo(() => readSavedSession(pack), [pack]);
  const [tabs, setTabs] = useState<EditorTab[]>(initialSession.tabs);
  const [activeTabId, setActiveTabId] = useState(initialSession.activeTabId);
  const [editingTabId, setEditingTabId] = useState<string | null>(null);
  const [editingTabName, setEditingTabName] = useState('');
  const tabNameInputRef = useRef<HTMLInputElement | null>(null);
  const nextTabCounterRef = useRef(initialSession.nextTabCounter);
  const hasUnsavedChangesRef = useRef(false);
  const isFirstSessionEffectRef = useRef(true);

  const [theme, setTheme] = useState<ThemePreference>(readInitialTheme);
  const [features, setFeatures] = useState<EditorFeatureToggles>({
    lineNumbers: true,
    lineWrapping: false,
    highlightActiveLine: false,
  });
  const [fontSize, setFontSize] = useState<EditorFontSize>(18);
  const [lineSpacing, setLineSpacing] = useState<EditorLineSpacing>(1.6);
  const [strictnessSlider, setStrictnessSlider] = useState<number>(1);
  const [wallpaper, setWallpaper] = useState<string>(() => {
    try {
      return localStorage.getItem(WALLPAPER_STORAGE_KEY) || 'shader-sphere';
    } catch {
      return 'shader-sphere';
    }
  });
  const [customWallpaper, setCustomWallpaper] = useState<CustomWallpaper | null>(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_WALLPAPER_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as CustomWallpaper;
        if (typeof parsed?.name === 'string' && typeof parsed?.dataUrl === 'string') {
          return parsed;
        }
      }
    } catch {
      // Ignore malformed or blocked storage.
    }
    return null;
  });

  const handleWallpaperChange = useCallback((id: string) => {
    setWallpaper(id);
    try {
      localStorage.setItem(WALLPAPER_STORAGE_KEY, id);
    } catch {
      // Ignore storage write failures.
    }
  }, []);

  const handleUploadWallpaper = useCallback((file: File) => {
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const next: CustomWallpaper = { name: file.name, dataUrl: reader.result };
      setCustomWallpaper(next);
      setWallpaper('custom');
      try {
        localStorage.setItem(CUSTOM_WALLPAPER_STORAGE_KEY, JSON.stringify(next));
        localStorage.setItem(WALLPAPER_STORAGE_KEY, 'custom');
      } catch {
        // Ignore quota errors for large images; keep active for current session.
      }
    };
    reader.readAsDataURL(file);
  }, []);

  const handleClearCustomWallpaper = useCallback(() => {
    setCustomWallpaper(null);
    setWallpaper('default');
    try {
      localStorage.removeItem(CUSTOM_WALLPAPER_STORAGE_KEY);
      localStorage.setItem(WALLPAPER_STORAGE_KEY, 'default');
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const shellStyle = useMemo<React.CSSProperties | undefined>(() => {
    if (wallpaper === 'custom' && customWallpaper) {
      return {
        backgroundImage: `url("${customWallpaper.dataUrl}")`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
      };
    }
    const preset = DEFAULT_WALLPAPERS.find((w) => w.id === wallpaper);
    if (preset?.cssBackground) {
      return { background: preset.cssBackground };
    }
    return undefined;
  }, [wallpaper, customWallpaper]);
  // Hook for future teacher-level override; null uses the student's slider.
  const teacherStrictnessOverride: StrictnessLevel | null = null;
  const effectiveStrictness = useMemo(
    () =>
      resolveStrictnessLevel({
        sliderValue: strictnessSlider,
        teacherOverride: teacherStrictnessOverride,
      }),
    [strictnessSlider, teacherStrictnessOverride],
  );

  const [deviations, setDeviations] = useState<AnalysisDeviation[]>([]);
  const [selectedDeviationId, setSelectedDeviationId] = useState<string | null>(null);
  const [isUnderstandOpen, setIsUnderstandOpen] = useState(false);

  const [status, setStatus] = useState<RunStatus>('idle');
  const [outputChunks, setOutputChunks] = useState<OutputChunk[]>([]);
  const [forgivingOutcomes, setForgivingOutcomes] = useState<ForgivingOutcome[]>([]);
  const [scoreSummary, setScoreSummary] = useState<RunScoreSummary | null>(null);
  const [hasCompletedRun, setHasCompletedRun] = useState(false);
  const [wasBlocked, setWasBlocked] = useState(false);
  const [runtimeErrorLine, setRuntimeErrorLine] = useState<number | null>(null);
  const [episodeTotalsByTab, setEpisodeTotalsByTab] = useState<Record<string, number>>({});
  const episodeScorersRef = useRef<Map<string, EpisodeScorer>>(new Map());
  const recordedRunIdsRef = useRef<Set<number>>(new Set());
  const activeRunTabIdRef = useRef<string>(activeTabId);
  const shouldRevealDialogOnIdleRef = useRef(false);
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const [errorLine, setErrorLine] = useState<number | null>(null);
  const [hasGraphics, setHasGraphics] = useState(false);
  const [isGraphicsPlaying, setIsGraphicsPlaying] = useState(false);
  const graphicsRef = useRef<GraphicsPanelHandle | null>(null);

  const [isStepMode, setIsStepMode] = useState(false);
  const [stepLine, setStepLine] = useState<number | null>(null);
  const [callStack, setCallStack] = useState<CallFrameSnapshot[]>([]);
  const [isStepPlaying, setIsStepPlaying] = useState(false);
  const [writeRatio, setWriteRatio] = useState(0.694);
  const workspaceRef = useRef<HTMLElement | null>(null);

  const analysisRequestIdRef = useRef(0);
  const syntaxExtension = useMemo(() => pack.getSyntaxExtension?.(), [pack]);

  const activeTab = useMemo(
    () => tabs.find((tab) => tab.id === activeTabId) ?? tabs[0],
    [tabs, activeTabId],
  );
  const activeCodeRef = useRef(activeTab.code);
  activeCodeRef.current = activeTab.code;

  const runDeviations = useMemo<AnalysisDeviation[]>(() => {
    if (!hasCompletedRun || forgivingOutcomes.length === 0) return deviations;
    const code = activeTab.code;
    const lines = code.split('\n');
    const lineOffsets: number[] = [];
    let offset = 0;
    for (const ln of lines) {
      lineOffsets.push(offset);
      offset += ln.length + 1;
    }
    const mapped: AnalysisDeviation[] = [];
    for (let idx = 0; idx < forgivingOutcomes.length; idx++) {
      const o = forgivingOutcomes[idx];
      const lineNum = o.line ?? 1;
      const lineIdx = Math.max(0, Math.min(lines.length - 1, lineNum - 1));
      const baseOffset = lineOffsets[lineIdx] ?? 0;
      if ('diff' in o && o.diff && o.correctedCode !== null) {
        const span = computeEditSpan(o.diff);
        const row = buildMechanicalDialogRow(o.diff);
        if (row.typed && row.understood && row.explanation) {
          mapped.push({
            id: `run-${idx}-L${lineNum}`,
            line: lineNum,
            from: baseOffset + span.startCol,
            to: baseOffset + span.endCol,
            typed: row.typed,
            understood: row.understood,
            explanation: row.explanation,
          });
        }
      }
    }
    return mapped;
  }, [hasCompletedRun, forgivingOutcomes, deviations, activeTab.code]);

  const activeDeviation = useMemo(
    () => runDeviations.find((d) => d.id === selectedDeviationId) ?? runDeviations[0] ?? null,
    [runDeviations, selectedDeviationId],
  );

  // Sync theme preference to <meta name="color-scheme">, data-theme, and cross-tab storage.
  useEffect(() => {
    applyThemeToDocument(theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Non-fatal if storage is blocked.
    }

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleMediaChange = () => {
      if (theme === 'light dark') {
        applyThemeToDocument('light dark');
      }
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key === THEME_STORAGE_KEY) {
        const next = readInitialTheme();
        setTheme(next);
        applyThemeToDocument(next);
      }
    };

    mediaQuery.addEventListener('change', handleMediaChange);
    window.addEventListener('storage', handleStorage);
  return () => {
      mediaQuery.removeEventListener('change', handleMediaChange);
      window.removeEventListener('storage', handleStorage);
    };
  }, [theme]);

  useEffect(() => {
    pack.setStrictnessLevel?.(effectiveStrictness);
  }, [pack, effectiveStrictness]);

  // Subscribe to LanguagePack output, status, and mid-run input events.
  useEffect(() => {
    const offOutput = pack.onOutput((chunk) => {
      setOutputChunks((prev) => [...prev, chunk]);
      if (chunk.stream === 'stderr') {
        const parsed = formatPythonError(chunk.text);
        if (parsed.line !== null) {
          setErrorLine(parsed.line);
        }
      }
    });

    const offForgiving = pack.onForgivingOutcome?.((outcome) => {
      setForgivingOutcomes((prev) => [...prev, outcome]);
      if ('isRuntime' in outcome && outcome.isRuntime && outcome.line !== null) {
        setRuntimeErrorLine(outcome.line);
      }
      if (outcome.kind === 'directory_match') {
        const lines = activeCodeRef.current.split('\n');
        const lineText =
          outcome.diff?.before ??
          (outcome.line && outcome.line >= 1 && outcome.line <= lines.length
            ? lines[outcome.line - 1]
            : '');
        reportToMarkdownLog({
          signature: outcome.record.id,
          family: outcome.record.category,
          lineText,
          reason: `Directory match (${outcome.decision}): ${outcome.record.title}`,
        });
      } else if (outcome.kind === 'generic_repair') {
        const entry = logMiss({
          errorType: 'SyntaxError',
          lineText: outcome.diff.before,
          reachedStage: 'generic_repair',
        });
        reportToMarkdownLog({
          signature: entry.signature,
          family: entry.family,
          lineText: outcome.diff.before,
          reason: 'Repaired by generic repair (SyntaxError)',
        });
      } else if (outcome.kind === 'unresolved') {
        const colonIdx = outcome.errorSignature.indexOf(':');
        const errorType =
          colonIdx !== -1 ? outcome.errorSignature.slice(0, colonIdx).trim() : 'SyntaxError';
        const lines = activeCodeRef.current.split('\n');
        const lineText =
          outcome.line && outcome.line >= 1 && outcome.line <= lines.length
            ? lines[outcome.line - 1]
            : '';
        const entry = logMiss({
          errorType,
          lineText,
          reachedStage: 'final_message',
        });
        reportToMarkdownLog({
          signature: entry.signature,
          family: entry.family,
          lineText,
          reason: `Blocked / unresolved (${outcome.errorSignature})`,
        });
      }
      if (
        (outcome.kind === 'directory_match' && outcome.decision === 'refuse') ||
        outcome.kind === 'generic_repair' ||
        outcome.kind === 'unresolved'
      ) {
        if (outcome.line !== null) {
          setErrorLine(outcome.line);
        }
      }
    });

    const offForgivingEvaluation = pack.onForgivingEvaluation?.((evalSummary) => {
      setWasBlocked(!evalSummary.shouldRun);
      setScoreSummary({ score: evalSummary.attemptScore, deductions: evalSummary.deductions });
      if (recordedRunIdsRef.current.has(evalSummary.runId)) {
        return;
      }
      recordedRunIdsRef.current.add(evalSummary.runId);
      const tabId = activeRunTabIdRef.current;
      let scorer = episodeScorersRef.current.get(tabId);
      if (!scorer) {
        scorer = new EpisodeScorer();
        episodeScorersRef.current.set(tabId, scorer);
      }
      const snapshot = scorer.recordAttempt(evalSummary.attemptScore);
      setEpisodeTotalsByTab((prev) => ({ ...prev, [tabId]: snapshot.episodeTotal }));
    });

    const offStatus = pack.onStatusChange((nextStatus) => {
      setStatus(nextStatus);
      if (nextStatus === 'idle') {
        setPendingPrompt(null);
        setIsStepMode(false);
        setStepLine(null);
        setIsStepPlaying(false);
        setHasCompletedRun(true);
      }
    });

    const offInput = pack.onInputRequest((promptText) => {
      setPendingPrompt(promptText);
      setIsStepPlaying(false);
    });

    const offGraphics = pack.onGraphics?.((commands) => {
      if (commands.length === 0) return;
      setHasGraphics(true);
      graphicsRef.current?.enqueue(commands);
    });

    const offStep = pack.onStepPaused?.((snapshot: StepSnapshot) => {
      setStepLine(snapshot.line);
      setCallStack((prevStack) => {
        if (!snapshot.isDelta) {
          return snapshot.callStack;
        }
        return snapshot.callStack.map((frame, idx) => {
          const prevFrame =
            prevStack[idx]?.functionName === frame.functionName ? prevStack[idx] : undefined;
          if (!prevFrame) return frame;

          const merged = new Map<string, VariableSnapshot>(
            prevFrame.variables.map((v) => [v.name, { ...v, changed: false }]),
          );
          for (const v of frame.variables) {
            merged.set(v.name, v);
          }
          return {
            functionName: frame.functionName,
            variables: Array.from(merged.values()),
          };
        });
      });
    });

    return () => {
      offOutput();
      offForgiving?.();
      offForgivingEvaluation?.();
      offStatus();
      offInput();
      offGraphics?.();
      offStep?.();
    };
  }, [pack]);

  // Debounced analysis (~300 ms) that discards stale out-of-order results.
  useEffect(() => {
    const requestId = ++analysisRequestIdRef.current;
    const codeSnapshot = activeTab.code;

    const timer = window.setTimeout(() => {
      void pack.analyse(codeSnapshot).then((result) => {
        if (requestId !== analysisRequestIdRef.current) {
          return;
        }
        setDeviations(result.deviations);
        if (result.deviations.length === 0) {
          setIsUnderstandOpen(false);
          setSelectedDeviationId(null);
        } else {
          setSelectedDeviationId((prev) =>
            prev && result.deviations.some((d) => d.id === prev)
              ? prev
              : result.deviations[0].id,
          );
        }
      });
    }, ANALYSIS_DEBOUNCE_MS);
  return () => {
      window.clearTimeout(timer);
    };
  }, [pack, activeTab.code]);

  // Autosave session (debounced) and warn before closing if unsaved changes are pending.
  useEffect(() => {
    if (isFirstSessionEffectRef.current) {
      isFirstSessionEffectRef.current = false;
      return;
    }

    hasUnsavedChangesRef.current = true;
    const payload: SavedSession = {
      tabs,
      activeTabId,
      nextTabCounter: nextTabCounterRef.current,
    };

    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(payload));
        hasUnsavedChangesRef.current = false;
      } catch {
        // Ignore storage quota / privacy mode errors.
      }
    }, AUTOSAVE_DEBOUNCE_MS);
  return () => window.clearTimeout(timer);
  }, [tabs, activeTabId]);

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (hasUnsavedChangesRef.current) {
        event.preventDefault();
        event.returnValue = '';
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
  return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  const handleCodeChange = useCallback(
    (nextCode: string) => {
      setErrorLine(null);
      setTabs((prev) =>
        prev.map((tab) => (tab.id === activeTab.id ? { ...tab, code: nextCode } : tab)),
      );
    },
    [activeTab.id],
  );

  const handleSelectDeviation = useCallback((deviation: AnalysisDeviation) => {
    setSelectedDeviationId(deviation.id);
    setIsUnderstandOpen((prevOpen) => {
      if (prevOpen && selectedDeviationId === deviation.id) {
        return false;
      }
      return true;
    });
  }, [selectedDeviationId]);

  const handleCloseUnderstand = useCallback(() => {
    setIsUnderstandOpen(false);
  }, []);

  const handleToggleFeature = useCallback((key: keyof EditorFeatureToggles) => {
    setFeatures((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  // Apply Looks Settings (font size & line spacing) to CSS variables.
  useEffect(() => {
    document.documentElement.style.setProperty('--font-size-editor', `${fontSize}px`);
    document.documentElement.style.setProperty('--line-height-editor', String(lineSpacing));
  }, [fontSize, lineSpacing]);

  const handleRun = useCallback(() => {
    // Enter running state immediately (< 100 ms requirement) before async work begins.
    activeRunTabIdRef.current = activeTab.id;
    shouldRevealDialogOnIdleRef.current = true;
    setPendingPrompt(null);
    setOutputChunks([]);
    setForgivingOutcomes([]);
    setScoreSummary(null);
    setHasCompletedRun(false);
    setWasBlocked(false);
    setRuntimeErrorLine(null);
    setErrorLine(null);
    setIsUnderstandOpen(false);
    setSelectedDeviationId(null);
    setHasGraphics(false);
    setIsGraphicsPlaying(false);
    setIsStepMode(false);
    setStepLine(null);
    setCallStack([]);
    setIsStepPlaying(false);
    graphicsRef.current?.reset();
    setStatus('running');
    void pack.run(activeTab.code);
  }, [pack, activeTab.id, activeTab.code]);

  const handleStartStep = useCallback(() => {
    if (!pack.startStep) return;
    activeRunTabIdRef.current = activeTab.id;
    shouldRevealDialogOnIdleRef.current = true;
    setPendingPrompt(null);
    setOutputChunks([]);
    setForgivingOutcomes([]);
    setScoreSummary(null);
    setHasCompletedRun(false);
    setWasBlocked(false);
    setRuntimeErrorLine(null);
    setErrorLine(null);
    setIsUnderstandOpen(false);
    setSelectedDeviationId(null);
    setHasGraphics(false);
    setIsGraphicsPlaying(false);
    setIsStepMode(true);
    setStepLine(null);
    setCallStack([]);
    setIsStepPlaying(false);
    graphicsRef.current?.reset();
    setStatus('running');
    void pack.startStep(activeTab.code);
  }, [pack, activeTab.id, activeTab.code]);

  const handleStepNext = useCallback(() => {
    pack.stepNext?.();
  }, [pack]);

  const handleStepContinue = useCallback(() => {
    setIsStepPlaying(false);
    setStepLine(null);
    setIsStepMode(false);
    pack.stepContinue?.();
  }, [pack]);

  const handleRunToLine = useCallback(
    (line: number) => {
      setIsStepPlaying(false);
      pack.runToLine?.(line);
    },
    [pack],
  );

  // Auto-step timer at lowest speed when Auto is active in step mode.
  useEffect(() => {
    if (!isStepMode || !isStepPlaying || pendingPrompt !== null || stepLine === null) {
      return;
    }
    const timer = window.setTimeout(() => {
      pack.stepNext?.();
    }, 950);
    return () => window.clearTimeout(timer);
  }, [isStepMode, isStepPlaying, pendingPrompt, stepLine, pack]);

  const handleClearOutput = useCallback(() => {
    shouldRevealDialogOnIdleRef.current = false;
    setOutputChunks([]);
    setForgivingOutcomes([]);
    setScoreSummary(null);
    setHasCompletedRun(false);
    setWasBlocked(false);
    setRuntimeErrorLine(null);
    setErrorLine(null);
    setIsUnderstandOpen(false);
    setSelectedDeviationId(null);
  }, []);

  const handleApplyDiff = useCallback(
    (diff: LineDiff, runAfterApply: boolean) => {
      const updatedCode = replaceLineInCode(activeTab.code, diff.line, diff.after);
      setErrorLine(null);
      setForgivingOutcomes([]);
      setScoreSummary(null);
      setHasCompletedRun(false);
      setWasBlocked(false);
      setRuntimeErrorLine(null);
      setIsUnderstandOpen(false);
      setSelectedDeviationId(null);
      setTabs((prev) =>
        prev.map((tab) => (tab.id === activeTab.id ? { ...tab, code: updatedCode } : tab)),
      );
      if (runAfterApply) {
        activeRunTabIdRef.current = activeTab.id;
        shouldRevealDialogOnIdleRef.current = true;
        setPendingPrompt(null);
        setOutputChunks([]);
        setHasGraphics(false);
        setIsGraphicsPlaying(false);
        setIsStepMode(false);
        setStepLine(null);
        setCallStack([]);
        setIsStepPlaying(false);
        graphicsRef.current?.reset();
        setStatus('running');
        void pack.run(updatedCode);
      }
    },
    [activeTab.id, activeTab.code, pack],
  );

  const handleExportTeacherScores = useCallback(() => {
    const rows: TeacherExportRow[] = tabs.map((tab) => {
      const snap = episodeScorersRef.current.get(tab.id)?.getSnapshot();
      return {
        episodeTotal: snap?.episodeTotal ?? 100,
        submittedAttemptScore: snap?.submittedAttemptScore ?? snap?.lastAttemptScore ?? 100,
      };
    });
    const csv = formatTeacherExportCsv(rows);
    if (typeof document === 'undefined') return;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'arche-teacher-scores.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }, [tabs]);

  const visibleScoreSummary = hasCompletedRun ? scoreSummary : null;

  const handleStop = useCallback(() => {
    if (pendingPrompt !== null) {
      const prompt = pendingPrompt;
      setOutputChunks((prev) => [...prev, { text: `${prompt}\n`, stream: 'stdout' }]);
      setPendingPrompt(null);
    }
    graphicsRef.current?.stopPlayback();
    setIsGraphicsPlaying(false);
    setIsStepPlaying(false);
    setIsStepMode(false);
    setStepLine(null);
    pack.stop();
    setStatus('idle');
    setHasCompletedRun(true);
  }, [pack, pendingPrompt]);

  const effectiveStatus: RunStatus =
    status === 'waiting_input'
      ? 'waiting_input'
      : status === 'running' || isGraphicsPlaying
        ? 'running'
        : 'idle';

  // Reveal corrections dialog only after execution (or stepping) has completely ended.
  useEffect(() => {
    if (!shouldRevealDialogOnIdleRef.current) return;
    if (!hasCompletedRun || effectiveStatus !== 'idle' || isStepMode) return;
    shouldRevealDialogOnIdleRef.current = false;
    const hasRunCorrections = forgivingOutcomes.some(
      (o) => 'diff' in o && o.diff !== null && o.correctedCode !== null,
    );
    const firstCorrection = hasRunCorrections ? runDeviations[0] ?? null : null;
    if (firstCorrection) {
      setSelectedDeviationId(firstCorrection.id);
      setIsUnderstandOpen(true);
    } else {
      setIsUnderstandOpen(false);
    }
  }, [hasCompletedRun, effectiveStatus, isStepMode, forgivingOutcomes, runDeviations]);

  // Global shortcuts: Ctrl/Cmd+Enter to Run, F10/Enter to Step in step mode, Esc to Stop.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        handleRun();
        return;
      }

      if (event.key === 'Escape' && effectiveStatus !== 'idle') {
        event.preventDefault();
        handleStop();
        return;
      }

      if (isStepMode && pendingPrompt === null) {
        const target = event.target as HTMLElement | null;
        const isInputTarget =
          target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';
        if (event.key === 'F10' || (event.key === 'Enter' && !isInputTarget)) {
          event.preventDefault();
          handleStepNext();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [effectiveStatus, handleRun, handleStepNext, handleStop, isStepMode, pendingPrompt]);

  const handleSubmitInput = useCallback(
    (text: string) => {
      const prompt = pendingPrompt ?? '';
      setOutputChunks((prev) => [
        ...prev,
        { text: `${prompt}${text}\n`, stream: 'stdout' },
      ]);
      setPendingPrompt(null);
      pack.provideInput(text);
    },
    [pack, pendingPrompt],
  );

  const defaultExtension = useMemo(() => {
    const extDot = pack.defaultFileName.lastIndexOf('.');
    return extDot >= 0 ? pack.defaultFileName.slice(extDot) : '';
  }, [pack.defaultFileName]);

  const handleStartRenameTab = useCallback((tab: EditorTab) => {
    setActiveTabId(tab.id);
    setEditingTabId(tab.id);
    setEditingTabName(tab.name);
    requestAnimationFrame(() => {
      tabNameInputRef.current?.focus();
      tabNameInputRef.current?.select();
    });
  }, []);

  const handleAddTab = useCallback(() => {
    const idx = nextTabCounterRef.current++;
    const newTab: EditorTab = {
      id: `tab-${idx}`,
      name: '',
      code: '',
    };
    setTabs((prev) => [...prev, newTab]);
    setActiveTabId(newTab.id);
    setEditingTabId(newTab.id);
    setEditingTabName('');
    setIsUnderstandOpen(false);
    requestAnimationFrame(() => {
      tabNameInputRef.current?.focus();
    });
  }, []);

  const handleCommitTabName = useCallback(
    (tabId: string) => {
      const trimmed = editingTabName.trim();
      if (!trimmed) {
        setTabs((prev) => {
          const filtered = prev.filter((t) => t.id !== tabId);
          if (filtered.length === 0) {
            return [{ id: tabId, name: pack.defaultFileName, code: '' }];
          }
          if (activeTabId === tabId) {
            setActiveTabId(filtered[filtered.length - 1].id);
          }
          return filtered;
        });
      } else {
        const finalName =
          defaultExtension && !trimmed.includes('.') ? `${trimmed}${defaultExtension}` : trimmed;
        setTabs((prev) =>
          prev.map((t) => (t.id === tabId ? { ...t, name: finalName } : t)),
        );
      }
      setEditingTabId(null);
      setEditingTabName('');
    },
    [activeTabId, defaultExtension, editingTabName, pack.defaultFileName],
  );

  const handleCancelTabName = useCallback(
    (tabId: string) => {
      setTabs((prev) => {
        const target = prev.find((t) => t.id === tabId);
        if (target && target.name === '') {
          const filtered = prev.filter((t) => t.id !== tabId);
          if (filtered.length > 0 && activeTabId === tabId) {
            setActiveTabId(filtered[filtered.length - 1].id);
          }
          return filtered.length > 0 ? filtered : prev;
        }
        return prev;
      });
      setEditingTabId(null);
      setEditingTabName('');
    },
    [activeTabId],
  );

  const handleCloseTab = useCallback(
    (tabId: string) => {
      setTabs((prev) => {
        if (prev.length === 1) {
          return [{ ...prev[0], name: pack.defaultFileName, code: '' }];
        }
        const index = prev.findIndex((t) => t.id === tabId);
        const filtered = prev.filter((t) => t.id !== tabId);
        if (tabId === activeTabId) {
          const fallback = filtered[Math.max(0, index - 1)] ?? filtered[0];
          setActiveTabId(fallback.id);
        }
        return filtered;
      });
    },
    [activeTabId, pack.defaultFileName],
  );

  const [animatingHeaderBtn, setAnimatingHeaderBtn] = useState<'download' | 'upload' | null>(null);
  const headerAnimTimerRef = useRef<number | null>(null);

  const triggerHeaderBtnAnim = useCallback((btn: 'download' | 'upload') => {
    if (headerAnimTimerRef.current !== null) {
      window.clearTimeout(headerAnimTimerRef.current);
    }
    setAnimatingHeaderBtn(btn);
    headerAnimTimerRef.current = window.setTimeout(() => {
      setAnimatingHeaderBtn(null);
      headerAnimTimerRef.current = null;
    }, 450);
  }, []);

  const handleDownloadFile = useCallback(() => {
    const fileName =
      defaultExtension && !activeTab.name.includes('.')
        ? `${activeTab.name}${defaultExtension}`
        : activeTab.name || pack.defaultFileName;
    const blob = new Blob([activeTab.code], { type: 'text/x-python;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }, [activeTab.code, activeTab.name, defaultExtension, pack.defaultFileName]);

  const handleUploadFile = useCallback(
    (file: File) => {
      void file.text().then((content) => {
        const idx = nextTabCounterRef.current++;
        const newTab: EditorTab = {
          id: `tab-${idx}`,
          name: file.name,
          code: content,
        };
        setTabs((prev) => [...prev, newTab]);
        setActiveTabId(newTab.id);
        setIsUnderstandOpen(false);
      });
    },
    [],
  );

  const handleOpenExample = useCallback((example: ExampleProgram) => {
    const idx = nextTabCounterRef.current++;
    const newTab: EditorTab = {
      id: `tab-${idx}`,
      name: example.fileName,
      code: example.code,
    };
    setTabs((prev) => [...prev, newTab]);
    setActiveTabId(newTab.id);
    setIsUnderstandOpen(false);
  }, []);

  const handleResizerPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const workspace = workspaceRef.current;
    if (!workspace) return;

    const rect = workspace.getBoundingClientRect();
    const titleGroup = workspace.querySelector<HTMLElement>('.run-header-title-group');
    const actionsEl = workspace.querySelector<HTMLElement>('.run-actions');
    const minRunWidthPx =
      titleGroup && actionsEl
        ? titleGroup.scrollWidth + actionsEl.offsetWidth + 56
        : 360;
    const maxWriteRatio = Math.max(0.2, Math.min(0.85, (rect.width - minRunWidthPx - 12) / rect.width));

    let latestRatio = writeRatio;
    let rafId = 0;

    const applyRatio = (ratio: number) => {
      workspace.style.gridTemplateColumns = `${(ratio * 100).toFixed(3)}% 12px minmax(0, 1fr)`;
    };

    const updateFromClientX = (clientX: number) => {
      const next = (clientX - rect.left) / rect.width;
      latestRatio = Math.min(maxWriteRatio, Math.max(0.2, next));
      if (!rafId) {
        rafId = window.requestAnimationFrame(() => {
          rafId = 0;
          applyRatio(latestRatio);
        });
      }
    };

    document.body.style.userSelect = 'none';

    const onPointerMove = (moveEvent: PointerEvent) => {
      updateFromClientX(moveEvent.clientX);
    };

    const onPointerUp = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      document.body.style.userSelect = '';
      applyRatio(latestRatio);
      setWriteRatio(latestRatio);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  }, [writeRatio]);

  return (
    <div
      className={`arche-shell${wallpaper !== 'default' && wallpaper !== 'none' ? ' has-wallpaper' : ''}`}
      style={shellStyle}
    >
      {wallpaper === 'shader-sphere' ? <ShaderWallpaper /> : null}
      {wallpaper === 'obsidian-mesh' ? <ObsidianMeshWallpaper /> : null}
      {wallpaper === 'contour-drift' ? <ContourDriftWallpaper /> : null}
      {wallpaper === 'glass-cells' ? <GlassCellsWallpaper /> : null}
      {wallpaper === 'harmonic-ribbons' ? <HarmonicRibbonsWallpaper /> : null}
      {wallpaper === 'blueprint-isometric' ? <BlueprintIsometricWallpaper /> : null}
      {wallpaper === 'christmas' ? <ChristmasWallpaper /> : null}
      {wallpaper === 'menorah' ? <MenorahWallpaper /> : null}
      {wallpaper === 'diwali' ? <DiwaliWallpaper /> : null}
      {wallpaper === 'champagne-clockwork' ? <ChampagneClockworkWallpaper /> : null}
      {wallpaper === 'crescent-mashrabiya' ? <CrescentMashrabiyaWallpaper /> : null}
      {wallpaper === 'aurora-frost-pines' ? <AuroraFrostPinesWallpaper /> : null}
      {wallpaper === 'lunar-lanterns' ? <LunarLanternsWallpaper /> : null}
      {wallpaper === 'autumn-hearth' ? <AutumnHearthWallpaper /> : null}
      {wallpaper === 'swiss-drafting-grid' ? <SwissDraftingGridWallpaper /> : null}
      {wallpaper === 'swiss-construct-slices' ? <SwissConstructSlicesWallpaper /> : null}
      {wallpaper === 'swiss-index-lines' ? <SwissIndexLinesWallpaper /> : null}
      {wallpaper === 'space-black-hole' ? <BrutalistBlackHoleWallpaper /> : null}
      {wallpaper === 'space-earth' ? <BrutalistEarthWallpaper /> : null}
      {wallpaper === 'space-solar-system' ? <BrutalistSolarSystemWallpaper /> : null}
      {wallpaper === 'space-stars' ? <BrutalistStarsWallpaper /> : null}
      {wallpaper === 'default' ? (
        <FlickeringGrid squareSize={4} gridGap={6} color="#3f3f46" maxOpacity={0.18} flickerChance={0.1} />
      ) : null}
      <header className="arche-header">
        <div className="arche-header-left">
          <h1 className="arche-wordmark">ShamLang</h1>

          <nav className="arche-tabs" aria-label="Open files">
            <ul className="arche-tab-list">
              {tabs.map((tab) => {
                const isActive = tab.id === activeTab.id;
                const isEditing = tab.id === editingTabId;
  return (
                  <li key={tab.id} className={`arche-tab${isActive ? ' is-active' : ''}`}>
                    {isEditing ? (
                      <span className="arche-tab-name-sizer">
                        <span className="arche-tab-name-mirror" aria-hidden="true">
                          {editingTabName || ' '}
                        </span>
                        <input
                          ref={tabNameInputRef}
                          type="text"
                          className="arche-tab-name-input"
                          value={editingTabName}
                          onChange={(e) => setEditingTabName(e.target.value)}
                          onBlur={() => handleCommitTabName(tab.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                              handleCommitTabName(tab.id);
                            } else if (e.key === 'Escape') {
                              e.preventDefault();
                              handleCancelTabName(tab.id);
                            }
                          }}
                          aria-label="New file name"
                          autoComplete="off"
                          spellCheck={false}
                        />
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="arche-tab-select"
                        onClick={() => setActiveTabId(tab.id)}
                        onDoubleClick={() => handleStartRenameTab(tab)}
                        aria-current={isActive ? 'page' : undefined}
                      >
                        {tab.name}
                      </button>
                    )}
                    <button
                      type="button"
                      className="arche-tab-close"
                      onClick={() => handleCloseTab(tab.id)}
                      aria-label={`Close ${tab.name || 'new file'}`}
                    >
                      <span className="material-symbols-outlined" aria-hidden="true">close</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <button
              type="button"
              className="arche-new-tab-btn"
              onClick={handleAddTab}
              aria-label="New file tab"
            >
              <span className="material-symbols-outlined" aria-hidden="true">add</span>
            </button>
          </nav>
        </div>

        <div className="arche-header-right">
          <ExamplesMenu onOpenExample={handleOpenExample} />
          <button
            type="button"
            className={`settings-trigger-btn header-btn-download${animatingHeaderBtn === 'download' ? ' is-animating' : ''}`}
            onClick={() => {
              triggerHeaderBtnAnim('download');
              handleDownloadFile();
            }}
            aria-label="Download .py"
            title="Download .py"
          >
            <span className="material-symbols-outlined" aria-hidden="true">download</span>
          </button>
          <button
            type="button"
            className={`settings-trigger-btn header-btn-upload${animatingHeaderBtn === 'upload' ? ' is-animating' : ''}`}
            onClick={() => {
              triggerHeaderBtnAnim('upload');
              const input = document.getElementById('header-upload-input') as HTMLInputElement | null;
              input?.click();
            }}
            aria-label="Upload .py"
            title="Upload .py"
          >
            <span className="material-symbols-outlined" aria-hidden="true">upload</span>
          </button>
          <input
            id="header-upload-input"
            type="file"
            accept=".py,text/x-python,text/plain"
            className="visually-hidden"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                handleUploadFile(file);
                e.target.value = '';
              }
            }}
          />
          <SettingsMenu
            features={features}
            onToggleFeature={handleToggleFeature}
            fontSize={fontSize}
            onFontSizeChange={setFontSize}
            lineSpacing={lineSpacing}
            onLineSpacingChange={setLineSpacing}
            strictness={strictnessSlider}
            onStrictnessChange={setStrictnessSlider}
            wallpaper={wallpaper}
            onWallpaperChange={handleWallpaperChange}
            customWallpaper={customWallpaper}
            onUploadWallpaper={handleUploadWallpaper}
            onClearCustomWallpaper={handleClearCustomWallpaper}
            onExportMissLog={() => downloadMissLogJson()}
            onExportTeacherScores={handleExportTeacherScores}
          />
        </div>
      </header>

      <main
        ref={workspaceRef}
        className="arche-workspace"
        style={
          {
            '--panel-write-ratio': `${writeRatio}fr`,
            '--panel-run-ratio': `${1 - writeRatio}fr`,
          } as React.CSSProperties
        }
      >
        <section className="panel panel-write" aria-label="Write">
          <WriteEditor
            code={activeTab.code}
            onChange={handleCodeChange}
            deviations={runDeviations}
            onSelectDeviation={handleSelectDeviation}
            errorLine={errorLine}
            stepLine={stepLine}
            isStepMode={isStepMode}
            onRunToLine={handleRunToLine}
            features={features}
            syntaxExtension={syntaxExtension}
          />

          <UnderstandPanel
            deviation={activeDeviation}
            isOpen={isUnderstandOpen && effectiveStatus === 'idle' && !isStepMode}
            onClose={handleCloseUnderstand}
          />
        </section>

        <div
          className="panel-resizer"
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize code and output panels"
          tabIndex={0}
          onPointerDown={handleResizerPointerDown}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') {
              e.preventDefault();
              setWriteRatio((r) => Math.max(0.2, r - 0.03));
            } else if (e.key === 'ArrowRight') {
              e.preventDefault();
              setWriteRatio((r) => Math.min(0.85, r + 0.03));
            }
          }}
        />

        <RunPanel
          outputChunks={outputChunks}
          status={effectiveStatus}
          pendingPrompt={pendingPrompt}
          forgivingOutcomes={forgivingOutcomes}
          scoreSummary={visibleScoreSummary}
          episodeTotal={episodeTotalsByTab[activeTab.id] ?? 100}
          wasBlocked={wasBlocked}
          runtimeErrorLine={runtimeErrorLine}
          onApplyDiff={handleApplyDiff}
          hasGraphics={hasGraphics}
          graphicsRef={graphicsRef}
          onGraphicsPlaybackChange={setIsGraphicsPlaying}
          onClearGraphics={() => setHasGraphics(false)}
          isStepMode={isStepMode}
          stepLine={stepLine}
          isStepPlaying={isStepPlaying}
          callStack={callStack}
          supportsStep={Boolean(pack.startStep)}
          onRun={handleRun}
          onStartStep={handleStartStep}
          onStepNext={handleStepNext}
          onToggleStepPlay={() => setIsStepPlaying((p) => !p)}
          onStepContinue={handleStepContinue}
          onStop={handleStop}
          onClear={handleClearOutput}
          onSubmitInput={handleSubmitInput}
        />
      </main>
    </div>
  );
}
