import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { EXAMPLE_PROGRAMS, type ExampleProgram } from '../examples';
import type { EditorFeatureToggles } from './WriteEditor';

export type EditorFontSize = 'sm' | 'md' | 'lg';
export type EditorLineSpacing = 'compact' | 'normal' | 'relaxed';

interface SettingsMenuProps {
  features: EditorFeatureToggles;
  onToggleFeature: (key: keyof EditorFeatureToggles) => void;
  fontSize: EditorFontSize;
  onFontSizeChange: (size: EditorFontSize) => void;
  lineSpacing: EditorLineSpacing;
  onLineSpacingChange: (spacing: EditorLineSpacing) => void;
  onOpenExample: (example: ExampleProgram) => void;
}

/**
 * Compact settings popover triggered from the top-right gear icon.
 * Uses native Popover API with CSS Anchor Positioning + fallback.
 */
interface SegmentedPillProps<T extends string> {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  isOpen: boolean;
  onChange: (value: T) => void;
}

function SegmentedPill<T extends string>({
  label,
  options,
  value,
  isOpen,
  onChange,
}: SegmentedPillProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [pillStyle, setPillStyle] = useState<{ left: number; width: number }>({ left: 0, width: 0 });

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const activeBtn = container.querySelector<HTMLButtonElement>('.settings-segment-btn.is-active');
    if (!activeBtn) return;
    setPillStyle({ left: activeBtn.offsetLeft, width: activeBtn.offsetWidth });
  }, [value, isOpen]);

  return (
    <div ref={containerRef} className="settings-segmented" role="radiogroup" aria-label={label}>
      <span
        className="pill"
        aria-hidden="true"
        style={{
          width: `${pillStyle.width}px`,
          transform: `translate3d(${pillStyle.left}px, 0, 0)`,
        }}
      />
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          role="radio"
          aria-checked={value === opt.value}
          className={`settings-segment-btn${value === opt.value ? ' is-active' : ''}`}
          onClick={() => onChange(opt.value)}
        >
          {opt.label}
        </button>
      ))}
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
  onOpenExample,
}: SettingsMenuProps) {
  const popoverId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [openSections, setOpenSections] = useState<Record<'looks' | 'examples', boolean>>({
    looks: true,
    examples: false,
  });
  const toggleSection = (key: 'looks' | 'examples') => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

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
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          width="24"
          height="24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="12" r="3.2" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
        </svg>
      </button>

      <div
        ref={popoverRef}
        id={popoverId}
        popover="auto"
        className="settings-popover"
        role="dialog"
        aria-label="Settings"
      >
        <div className={`settings-section acc-item${openSections.looks ? ' open' : ''}`}>
          <button
            type="button"
            className="acc-header"
            aria-expanded={openSections.looks}
            onClick={() => toggleSection('looks')}
          >
            <span className="settings-section-label">Looks</span>
            <svg className="chev" aria-hidden="true" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="4 6 8 10 12 6" />
            </svg>
          </button>
          <div className="acc-body">

          <div className="settings-control-group">
            <span className="settings-sub-label">Font size</span>
            <SegmentedPill
              label="Font size"
              options={[
                { value: 'sm', label: 'Small' },
                { value: 'md', label: 'Medium' },
                { value: 'lg', label: 'Large' },
              ]}
              value={fontSize}
              isOpen={isOpen}
              onChange={onFontSizeChange}
            />
          </div>

          <div className="settings-control-group">
            <span className="settings-sub-label">Line spacing</span>
            <SegmentedPill
              label="Line spacing"
              options={[
                { value: 'compact', label: 'Compact' },
                { value: 'normal', label: 'Normal' },
                { value: 'relaxed', label: 'Relaxed' },
              ]}
              value={lineSpacing}
              isOpen={isOpen}
              onChange={onLineSpacingChange}
            />
          </div>

          {[
            { key: 'lineNumbers' as const, label: 'Line numbers' },
            { key: 'lineWrapping' as const, label: 'Word wrap' },
            { key: 'highlightActiveLine' as const, label: 'Active line highlight' },
          ].map((item) => {
            const isOn = features[item.key];
            return (
              <label key={item.key} className="settings-toggle-row">
                <span>{item.label}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isOn}
                  className={`switch${isOn ? ' on' : ''}`}
                  onClick={() => onToggleFeature(item.key)}
                >
                  <span className="switch-knob" aria-hidden="true" />
                </button>
              </label>
            );
          })}
          </div>
        </div>

        <hr className="settings-divider" />

        <div className={`settings-section acc-item${openSections.examples ? ' open' : ''}`}>
          <button
            type="button"
            className="acc-header"
            aria-expanded={openSections.examples}
            onClick={() => toggleSection('examples')}
          >
            <span className="settings-section-label">Examples</span>
            <svg className="chev" aria-hidden="true" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="4 6 8 10 12 6" />
            </svg>
          </button>
          <div className="acc-body">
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
      </div>
    </div>
  );
}
