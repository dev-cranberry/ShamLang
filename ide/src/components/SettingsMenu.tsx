import { useEffect, useId, useRef, useState } from 'react';
import { EXAMPLE_PROGRAMS, type ExampleProgram } from '../examples';
import type { EditorFeatureToggles } from './WriteEditor';

export type EditorFontSize = number;
export type EditorLineSpacing = number;

export interface WallpaperOption {
  id: string;
  label: string;
  /** CSS background value, or undefined for special modes ('default' / 'custom'). */
  cssBackground?: string;
}

export const DEFAULT_WALLPAPERS: WallpaperOption[] = [
  { id: 'shader-sphere', label: 'Shader Gradient' },
  { id: 'obsidian-mesh', label: 'Obsidian Mesh' },
  { id: 'contour-drift', label: 'Countour Drift' },
  { id: 'glass-cells', label: 'Glass Cells' },
  { id: 'harmonic-ribbons', label: 'Harmonic Ribbons' },
  { id: 'blueprint-isometric', label: 'Blueprint Isometric' },
  { id: 'christmas', label: 'Christmas' },
  { id: 'menorah', label: 'Menorah' },
  { id: 'diwali', label: 'Diwali' },
  { id: 'swiss-drafting-grid', label: 'Drafting Grid' },
  { id: 'swiss-construct-slices', label: 'Construct Slices' },
  { id: 'swiss-index-lines', label: 'Index Lines' },
  { id: 'space-black-hole', label: 'Black Hole' },
  { id: 'space-earth', label: 'Earth' },
  { id: 'space-solar-system', label: 'Solar System' },
  { id: 'space-stars', label: 'Stars' },
];

export interface CustomWallpaper {
  name: string;
  dataUrl: string;
}

interface SettingsMenuProps {
  features: EditorFeatureToggles;
  onToggleFeature: (key: keyof EditorFeatureToggles) => void;
  fontSize: EditorFontSize;
  onFontSizeChange: (size: EditorFontSize) => void;
  lineSpacing: EditorLineSpacing;
  onLineSpacingChange: (spacing: EditorLineSpacing) => void;
  strictness: number;
  onStrictnessChange: (value: number) => void;
  wallpaper: string;
  onWallpaperChange: (id: string) => void;
  customWallpaper: CustomWallpaper | null;
  onUploadWallpaper: (file: File) => void;
  onClearCustomWallpaper: () => void;
  onExportMissLog?: () => void;
  onExportTeacherScores?: () => void;
}

interface M3SliderProps {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
}

function M3Slider({ label, min, max, step, value, onChange }: M3SliderProps) {
  const clamped = Math.min(max, Math.max(min, value));
  const percent = max > min ? ((clamped - min) / (max - min)) * 100 : 0;

  return (
    <div
      className="m3-slider"
      style={{ '--slider-pct': `${percent}%` } as React.CSSProperties}
    >
      <div className="m3-slider-track-left" aria-hidden="true" />
      <div className="m3-slider-track-right" aria-hidden="true" />
      <div className="m3-slider-thumb" aria-hidden="true" />
      <input
        type="range"
        className="m3-slider-input"
        min={min}
        max={max}
        step={step}
        value={clamped}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

export function SettingsMenu({
  features,
  onToggleFeature,
  fontSize,
  onFontSizeChange,
  lineSpacing,
  onLineSpacingChange,
  strictness,
  onStrictnessChange,
  wallpaper,
  onWallpaperChange,
  customWallpaper,
  onUploadWallpaper,
  onClearCustomWallpaper,
  onExportMissLog,
  onExportTeacherScores,
}: SettingsMenuProps) {
  const popoverId = useId();
  const wallpaperPopoverId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const wallpaperPopoverRef = useRef<HTMLDivElement | null>(null);
  const wallpaperInputRef = useRef<HTMLInputElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isWallpaperOpen, setIsWallpaperOpen] = useState(false);

  useEffect(() => {
    const el = wallpaperPopoverRef.current;
    if (!el) return;
    const handleToggle = (e: Event) => {
      const toggleEvent = e as ToggleEvent;
      setIsWallpaperOpen(toggleEvent.newState === 'open');
    };
    el.addEventListener('toggle', handleToggle);
    return () => el.removeEventListener('toggle', handleToggle);
  }, []);

  const activeWallpaperLabel =
    wallpaper === 'custom' && customWallpaper
      ? `Custom: ${customWallpaper.name}`
      : DEFAULT_WALLPAPERS.find((wp) => wp.id === wallpaper)?.label ?? 'Wallpaper';

  useEffect(() => {
    const el = popoverRef.current;
    if (!el) return;

    const handleToggle = (event: Event) => {
      const toggleEvent = event as ToggleEvent;
      setIsOpen(toggleEvent.newState === 'open');
    };

    el.addEventListener('toggle', handleToggle);
    return () => el.removeEventListener('toggle', handleToggle);
  }, []);

  return (
    <div className="settings-anchor-wrap">
      <button
        ref={triggerRef}
        type="button"
        className="settings-trigger-btn"
        popoverTarget={popoverId}
        aria-expanded={isOpen}
        aria-controls={popoverId}
        aria-label="Editor settings"
      >
        <span className="material-symbols-outlined" aria-hidden="true">settings</span>
      </button>

      <div
        ref={popoverRef}
        id={popoverId}
        popover="auto"
        className="settings-popover"
        role="dialog"
        aria-label="Appearance"
      >
        <div className="appearance-header">
          <span className="material-symbols-outlined appearance-header-icon" aria-hidden="true">
            visibility
          </span>
          <span className="appearance-header-title">Appearance</span>
        </div>

        <div className="settings-control-group">
          <span className="settings-sub-label">Font size</span>
          <M3Slider
            label="Font size"
            min={14}
            max={22}
            step={4}
            value={fontSize}
            onChange={onFontSizeChange}
          />
        </div>

        <div className="settings-control-group">
          <span className="settings-sub-label">Line spacing</span>
          <M3Slider
            label="Line spacing"
            min={1.3}
            max={1.9}
            step={0.3}
            value={lineSpacing}
            onChange={onLineSpacingChange}
          />
        </div>

        <div className="settings-control-group">
          <span className="settings-sub-label">Strictness</span>
          <M3Slider
            label="Strictness"
            min={0}
            max={2}
            step={1}
            value={strictness}
            onChange={onStrictnessChange}
          />
        </div>

        <div className="settings-control-group">
          <span className="settings-sub-label">Wallpaper</span>
          <div className="settings-anchor-wrap examples-anchor-wrap">
            <button
              type="button"
              className="examples-trigger-btn wallpaper-trigger-btn"
              popoverTarget={wallpaperPopoverId}
              aria-expanded={isWallpaperOpen}
              aria-haspopup="true"
              aria-label="Wallpaper"
              title={activeWallpaperLabel}
            >
              <span className="wallpaper-label-truncate">{activeWallpaperLabel}</span>
              <span className="material-symbols-outlined examples-chev" aria-hidden="true">
                keyboard_arrow_down
              </span>
            </button>

            <div
              id={wallpaperPopoverId}
              ref={wallpaperPopoverRef}
              popover="auto"
              className="settings-popover examples-popover wallpaper-popover"
              role="dialog"
              aria-label="Wallpaper"
            >
              <div className="settings-control-group">
                <span className="settings-sub-label">Geometric</span>
                <div className="settings-examples-grid">
                  {DEFAULT_WALLPAPERS.filter(
                    (wp) =>
                      wp.id !== 'christmas' &&
                      wp.id !== 'menorah' &&
                      wp.id !== 'diwali' &&
                      !wp.id.startsWith('swiss-') &&
                      !wp.id.startsWith('space-')
                  ).map((wp) => (
                    <button
                      key={wp.id}
                      type="button"
                      className={`settings-example-btn wallpaper-pill-btn${wallpaper === wp.id ? ' is-active' : ''}`}
                      title={wp.label}
                      onClick={() => {
                        onWallpaperChange(wp.id);
                        wallpaperPopoverRef.current?.hidePopover?.();
                      }}
                    >
                      {wp.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="settings-control-group" style={{ marginBlockStart: '0.75rem' }}>
                <span className="settings-sub-label">Swiss</span>
                <div className="settings-examples-grid">
                  {DEFAULT_WALLPAPERS.filter((wp) => wp.id.startsWith('swiss-')).map((wp) => (
                    <button
                      key={wp.id}
                      type="button"
                      className={`settings-example-btn wallpaper-pill-btn${wallpaper === wp.id ? ' is-active' : ''}`}
                      title={wp.label}
                      onClick={() => {
                        onWallpaperChange(wp.id);
                        wallpaperPopoverRef.current?.hidePopover?.();
                      }}
                    >
                      {wp.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="settings-control-group" style={{ marginBlockStart: '0.75rem' }}>
                <span className="settings-sub-label">Out of this world</span>
                <div className="settings-examples-grid">
                  {DEFAULT_WALLPAPERS.filter((wp) => wp.id.startsWith('space-')).map((wp) => (
                    <button
                      key={wp.id}
                      type="button"
                      className={`settings-example-btn wallpaper-pill-btn${wallpaper === wp.id ? ' is-active' : ''}`}
                      title={wp.label}
                      onClick={() => {
                        onWallpaperChange(wp.id);
                        wallpaperPopoverRef.current?.hidePopover?.();
                      }}
                    >
                      {wp.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="settings-control-group" style={{ marginBlockStart: '0.75rem' }}>
                <span className="settings-sub-label">Festive</span>
                <div className="settings-examples-grid">
                  {DEFAULT_WALLPAPERS.filter(
                    (wp) => wp.id === 'christmas' || wp.id === 'menorah' || wp.id === 'diwali'
                  ).map((wp) => (
                    <button
                      key={wp.id}
                      type="button"
                      className={`settings-example-btn wallpaper-pill-btn${wallpaper === wp.id ? ' is-active' : ''}`}
                      title={wp.label}
                      onClick={() => {
                        onWallpaperChange(wp.id);
                        wallpaperPopoverRef.current?.hidePopover?.();
                      }}
                    >
                      {wp.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="appearance-toggles">
          {[
            { key: 'lineNumbers' as const, label: 'Line Numbers' },
            { key: 'lineWrapping' as const, label: 'Word Wrap' },
            { key: 'highlightActiveLine' as const, label: 'Active Line Highlight' },
          ].map((item) => {
            const isOn = features[item.key];
            return (
              <label key={item.key} className="settings-toggle-row">
                <span>{item.label}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isOn}
                  className={`switch m3-switch${isOn ? ' on' : ''}`}
                  onClick={() => onToggleFeature(item.key)}
                >
                  <span className="switch-knob" aria-hidden="true">
                    {isOn ? (
                      <span className="material-symbols-outlined switch-check">check</span>
                    ) : null}
                  </span>
                </button>
              </label>
            );
          })}
        </div>
        {onExportMissLog || onExportTeacherScores ? (
          <div className="settings-control-group">
            {onExportMissLog ? (
              <button
                type="button"
                className="settings-example-btn"
                onClick={onExportMissLog}
              >
                Export Miss Log (JSON)
              </button>
            ) : null}
            {onExportTeacherScores ? (
              <button
                type="button"
                className="settings-example-btn"
                onClick={onExportTeacherScores}
              >
                Export Teacher Scores (CSV)
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function ExamplesMenu({
  onOpenExample,
}: {
  onOpenExample: (example: ExampleProgram) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const popoverId = useId();

  useEffect(() => {
    const el = popoverRef.current;
    if (!el) return;
    const handleToggle = (e: Event) => {
      const toggleEvent = e as ToggleEvent;
      setIsOpen(toggleEvent.newState === 'open');
    };
    el.addEventListener('toggle', handleToggle);
    return () => el.removeEventListener('toggle', handleToggle);
  }, []);

  return (
    <div className="settings-anchor-wrap examples-anchor-wrap">
      <button
        type="button"
        className="examples-trigger-btn"
        popoverTarget={popoverId}
        aria-expanded={isOpen}
        aria-haspopup="true"
        aria-label="Examples"
        title="Examples"
      >
        <span>Examples</span>
        <span className="material-symbols-outlined examples-chev" aria-hidden="true">
          keyboard_arrow_down
        </span>
      </button>

      <div
        id={popoverId}
        ref={popoverRef}
        popover="auto"
        className="settings-popover examples-popover"
        role="dialog"
        aria-label="Examples"
      >
        <div className="settings-examples-grid">
          {EXAMPLE_PROGRAMS.map((example) => (
            <button
              key={example.id}
              type="button"
              className="settings-example-btn"
              onClick={() => {
                onOpenExample(example);
                popoverRef.current?.hidePopover?.();
              }}
            >
              {example.title}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
