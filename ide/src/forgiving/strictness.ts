import type { StrictnessConfig, StrictnessLevel } from './types';

/**
 * Resolves the active internal strictness level from the settings slider,
 * allowing a future teacher-level override to take precedence.
 */
export function resolveStrictnessLevel(config: StrictnessConfig): StrictnessLevel {
  if (config.teacherOverride) {
    return config.teacherOverride;
  }

  const rounded = Math.round(config.sliderValue);
  if (rounded <= 0) return 'gentle';
  if (rounded === 1) return 'standard';
  return 'strict';
}

export function strictnessLevelToSlider(level: StrictnessLevel): number {
  if (level === 'gentle') return 0;
  if (level === 'standard') return 1;
  return 2;
}
