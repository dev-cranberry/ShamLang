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
  { id: 'champagne-clockwork', label: 'Champagne Clockwork' },
  { id: 'crescent-mashrabiya', label: 'Crescent Mashrabiya' },
  { id: 'aurora-frost-pines', label: 'Aurora Frost Pines' },
  { id: 'lunar-lanterns', label: 'Lunar Lanterns' },
  { id: 'autumn-hearth', label: 'Autumn Hearth' },
  { id: 'default', label: 'Default Grid' },
  { id: 'none', label: 'Solid Background' },
  {
    id: 'aurora',
    label: 'Aurora',
    cssBackground:
      'radial-gradient(at 20% 20%, rgba(56, 189, 248, 0.28) 0px, transparent 50%), radial-gradient(at 80% 10%, rgba(168, 85, 247, 0.25) 0px, transparent 50%), radial-gradient(at 50% 90%, rgba(45, 212, 191, 0.22) 0px, transparent 55%), var(--color-bg)',
  },
  {
    id: 'sunset',
    label: 'Sunset',
    cssBackground:
      'linear-gradient(135deg, rgba(251, 146, 60, 0.26) 0%, rgba(244, 63, 94, 0.22) 50%, rgba(88, 28, 135, 0.28) 100%), var(--color-bg)',
  },
  {
    id: 'ocean',
    label: 'Ocean',
    cssBackground:
      'linear-gradient(160deg, rgba(14, 165, 233, 0.26) 0%, rgba(37, 99, 235, 0.22) 55%, rgba(15, 23, 42, 0.35) 100%), var(--color-bg)',
  },
  {
    id: 'forest',
    label: 'Forest',
    cssBackground:
      'linear-gradient(145deg, rgba(34, 197, 94, 0.22) 0%, rgba(16, 185, 129, 0.18) 50%, rgba(15, 118, 110, 0.28) 100%), var(--color-bg)',
  },
  {
    id: 'midnight',
    label: 'Midnight',
    cssBackground:
      'radial-gradient(circle at 50% 0%, rgba(99, 102, 241, 0.25) 0%, transparent 60%), var(--color-bg)',
  },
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
  const wallpaperSelectId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const wallpaperInputRef = useRef<HTMLInputElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);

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
            min={12}
            max={28}
            step={1}
            value={fontSize}
            onChange={onFontSizeChange}
          />
        </div>

        <div className="settings-control-group">
          <span className="settings-sub-label">Line spacing</span>
          <M3Slider
            label="Line spacing"
            min={1.2}
            max={2.2}
            step={0.05}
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
          <label htmlFor={wallpaperSelectId} className="settings-sub-label">
            Wallpaper
          </label>
          <select
            id={wallpaperSelectId}
            className="settings-select"
            value={wallpaper}
            onChange={(e) => {
              if (e.target.value === '__upload__') {
                wallpaperInputRef.current?.click();
                return;
              }
              onWallpaperChange(e.target.value);
            }}
          >
            {DEFAULT_WALLPAPERS.map((wp) => (
              <option key={wp.id} value={wp.id}>
                {wp.label}
              </option>
            ))}
            {customWallpaper ? (
              <option value="custom">Custom: {customWallpaper.name}</option>
            ) : null}
            <option value="__upload__">Upload image...</option>
          </select>
          <div className="settings-wallpaper-actions">
            <button
              type="button"
              className="settings-example-btn"
              onClick={() => wallpaperInputRef.current?.click()}
            >
              Upload Wallpaper
            </button>
            {customWallpaper ? (
              <button
                type="button"
                className="settings-example-btn"
                onClick={onClearCustomWallpaper}
                aria-label="Remove custom wallpaper"
              >
                Remove
              </button>
            ) : null}
          </div>
          <input
            ref={wallpaperInputRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                onUploadWallpaper(file);
                e.target.value = '';
              }
            }}
          />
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
