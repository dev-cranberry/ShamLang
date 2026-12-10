import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import type { GraphicsCommand, TurtleShape } from '../workers/protocol';

const LOGICAL_WIDTH = 800;
const LOGICAL_HEIGHT = 600;

export interface GraphicsPanelHandle {
  enqueue(commands: GraphicsCommand[]): void;
  stopPlayback(): void;
  reset(): void;
}

interface GraphicsPanelProps {
  isVisible: boolean;
  onPlaybackChange: (isPlaying: boolean) => void;
  onClearScene?: () => void;
}

interface TurtleCursor {
  id: string;
  x: number;
  y: number;
  heading: number;
  visible: boolean;
  shape: TurtleShape;
  penColor: string;
  fillColor: string;
}

type SceneOp =
  | { kind: 'line'; turtleId: string; x1: number; y1: number; x2: number; y2: number; color: string; width: number }
  | { kind: 'dot'; turtleId: string; x: number; y: number; size: number; color: string }
  | { kind: 'fill_polygon'; points: [number, number][]; color: string }
  | { kind: 'write'; turtleId: string; x: number; y: number; text: string; font: string; align: 'left' | 'center' | 'right'; color: string }
  | { kind: 'stamp'; turtleId: string; x: number; y: number; heading: number; shape: TurtleShape; penColor: string; fillColor: string };

interface ActiveLineAnim {
  cmd: Extract<GraphicsCommand, { kind: 'line' }>;
  distance: number;
  traveled: number;
}

function drawTurtleShape(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  headingDeg: number,
  shape: TurtleShape,
  penColor: string,
  fillColor: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((headingDeg * Math.PI) / 180);
  ctx.strokeStyle = penColor;
  ctx.fillStyle = fillColor;
  ctx.lineWidth = 1.5;

  if (shape === 'blank') {
    ctx.restore();
    return;
  }

  if (shape === 'circle') {
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (shape === 'square') {
    ctx.beginPath();
    ctx.rect(-7, -7, 14, 14);
    ctx.fill();
    ctx.stroke();
  } else if (shape === 'triangle') {
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(-6, 7);
    ctx.lineTo(-6, -7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (shape === 'turtle') {
    // Shell
    ctx.beginPath();
    ctx.ellipse(0, 0, 8, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Head
    ctx.beginPath();
    ctx.arc(9.5, 0, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Flippers
    for (const [fx, fy] of [
      [4, 7],
      [4, -7],
      [-5, 6.5],
      [-5, -6.5],
    ]) {
      ctx.beginPath();
      ctx.arc(fx, fy, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else {
    // Classic arrow
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-6, 6);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-6, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

export const GraphicsPanel = forwardRef<GraphicsPanelHandle, GraphicsPanelProps>(
  function GraphicsPanel({ isVisible, onPlaybackChange, onClearScene }, ref) {
    const stageRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const [canvasTitle, setCanvasTitle] = useState('');
    const [speedMultiplier, setSpeedMultiplier] = useState(1);
    const speedMultiplierRef = useRef(1);

    const queueRef = useRef<GraphicsCommand[]>([]);
    const activeLineRef = useRef<ActiveLineAnim | null>(null);
    const sceneRef = useRef<SceneOp[]>([]);
    const turtlesRef = useRef<Map<string, TurtleCursor>>(new Map());
    const bgColorRef = useRef<string>('#ffffff');
    const rafIdRef = useRef<number | null>(null);
    const lastTimeRef = useRef<number>(0);
    const isPlayingRef = useRef(false);

    const setPlaying = useCallback(
      (next: boolean) => {
        if (isPlayingRef.current !== next) {
          isPlayingRef.current = next;
          onPlaybackChange(next);
        }
      },
      [onPlaybackChange],
    );

    const renderScene = useCallback(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const cssW = canvas.width / dpr;
      const cssH = canvas.height / dpr;
      if (cssW <= 0 || cssH <= 0) return;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Background
      ctx.fillStyle = bgColorRef.current;
      ctx.fillRect(0, 0, cssW, cssH);

      // Map logical 800x600 (center origin, +y up) to canvas pixels
      const scale = Math.min(cssW / LOGICAL_WIDTH, cssH / LOGICAL_HEIGHT);
      ctx.translate(cssW / 2, cssH / 2);
      ctx.scale(scale, -scale);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Committed scene operations
      for (const op of sceneRef.current) {
        if (op.kind === 'line') {
          ctx.strokeStyle = op.color;
          ctx.lineWidth = op.width;
          ctx.beginPath();
          ctx.moveTo(op.x1, op.y1);
          ctx.lineTo(op.x2, op.y2);
          ctx.stroke();
        } else if (op.kind === 'dot') {
          ctx.fillStyle = op.color;
          ctx.beginPath();
          ctx.arc(op.x, op.y, op.size / 2, 0, Math.PI * 2);
          ctx.fill();
        } else if (op.kind === 'fill_polygon') {
          if (op.points.length >= 3) {
            ctx.fillStyle = op.color;
            ctx.beginPath();
            ctx.moveTo(op.points[0][0], op.points[0][1]);
            for (let i = 1; i < op.points.length; i++) {
              ctx.lineTo(op.points[i][0], op.points[i][1]);
            }
            ctx.closePath();
            ctx.fill();
          }
        } else if (op.kind === 'write') {
          ctx.save();
          ctx.translate(op.x, op.y);
          ctx.scale(1, -1);
          ctx.fillStyle = op.color;
          ctx.font = op.font;
          ctx.textAlign = op.align;
          ctx.textBaseline = 'alphabetic';
          ctx.fillText(op.text, 0, 0);
          ctx.restore();
        } else if (op.kind === 'stamp') {
          drawTurtleShape(
            ctx,
            op.x,
            op.y,
            op.heading,
            op.shape,
            op.penColor,
            op.fillColor,
          );
        }
      }

      // Currently animating partial line
      const active = activeLineRef.current;
      if (active) {
        const t = active.distance > 0 ? Math.min(1, active.traveled / active.distance) : 1;
        const cx = active.cmd.x1 + (active.cmd.x2 - active.cmd.x1) * t;
        const cy = active.cmd.y1 + (active.cmd.y2 - active.cmd.y1) * t;
        ctx.strokeStyle = active.cmd.color;
        ctx.lineWidth = active.cmd.width;
        ctx.beginPath();
        ctx.moveTo(active.cmd.x1, active.cmd.y1);
        ctx.lineTo(cx, cy);
        ctx.stroke();
      }

      // Active turtle cursors
      for (const cursor of turtlesRef.current.values()) {
        if (!cursor.visible) continue;
        drawTurtleShape(
          ctx,
          cursor.x,
          cursor.y,
          cursor.heading,
          cursor.shape,
          cursor.penColor,
          cursor.fillColor,
        );
      }

      ctx.restore();
    }, []);

    const applyInstantCommand = useCallback((cmd: GraphicsCommand) => {
      if (cmd.kind === 'bgcolor') {
        bgColorRef.current = cmd.color;
      } else if (cmd.kind === 'title') {
        setCanvasTitle(cmd.text);
      } else if (cmd.kind === 'clear_all') {
        sceneRef.current = [];
      } else if (cmd.kind === 'clear_turtle') {
        sceneRef.current = sceneRef.current.filter(
          (op) => !('turtleId' in op) || op.turtleId !== cmd.turtleId,
        );
      } else if (cmd.kind === 'turtle_state') {
        turtlesRef.current.set(cmd.turtleId, {
          id: cmd.turtleId,
          x: cmd.x,
          y: cmd.y,
          heading: cmd.heading,
          visible: cmd.visible,
          shape: cmd.shape,
          penColor: cmd.penColor,
          fillColor: cmd.fillColor,
        });
      } else if (cmd.kind === 'move') {
        turtlesRef.current.set(cmd.turtleId, {
          id: cmd.turtleId,
          x: cmd.x,
          y: cmd.y,
          heading: cmd.heading,
          visible: cmd.visible,
          shape: cmd.shape,
          penColor: cmd.penColor,
          fillColor: cmd.fillColor,
        });
      } else if (cmd.kind === 'dot') {
        sceneRef.current.push(cmd);
      } else if (cmd.kind === 'fill_polygon') {
        sceneRef.current.push(cmd);
      } else if (cmd.kind === 'write') {
        sceneRef.current.push(cmd);
      } else if (cmd.kind === 'stamp') {
        sceneRef.current.push(cmd);
      } else if (cmd.kind === 'line') {
        sceneRef.current.push({
          kind: 'line',
          turtleId: cmd.turtleId,
          x1: cmd.x1,
          y1: cmd.y1,
          x2: cmd.x2,
          y2: cmd.y2,
          color: cmd.color,
          width: cmd.width,
        });
        turtlesRef.current.set(cmd.turtleId, {
          id: cmd.turtleId,
          x: cmd.x2,
          y: cmd.y2,
          heading: cmd.heading,
          visible: cmd.visible,
          shape: cmd.shape,
          penColor: cmd.color,
          fillColor: cmd.fillColor,
        });
      }
    }, []);

    const tickPlayback = useCallback(
      (now: number) => {
        const dt = lastTimeRef.current > 0 ? Math.min(0.05, (now - lastTimeRef.current) / 1000) : 0.016;
        lastTimeRef.current = now;

        // Distance budget per frame for animated commands (speed 1..10).
        let frameBudgetPx = -1;
        let opsProcessed = 0;

        while (opsProcessed < 5000) {
          if (activeLineRef.current) {
            const active = activeLineRef.current;
            const pxPerSec =
              (100 + active.cmd.speed * active.cmd.speed * 30) * speedMultiplierRef.current;
            if (frameBudgetPx < 0) {
              frameBudgetPx = pxPerSec * dt;
            }
            const remaining = active.distance - active.traveled;
            if (frameBudgetPx >= remaining) {
              frameBudgetPx -= remaining;
              applyInstantCommand(active.cmd);
              activeLineRef.current = null;
              opsProcessed += 1;
              continue;
            } else {
              active.traveled += frameBudgetPx;
              const t = active.distance > 0 ? active.traveled / active.distance : 1;
              turtlesRef.current.set(active.cmd.turtleId, {
                id: active.cmd.turtleId,
                x: active.cmd.x1 + (active.cmd.x2 - active.cmd.x1) * t,
                y: active.cmd.y1 + (active.cmd.y2 - active.cmd.y1) * t,
                heading: active.cmd.heading,
                visible: active.cmd.visible,
                shape: active.cmd.shape,
                penColor: active.cmd.color,
                fillColor: active.cmd.fillColor,
              });
              break;
            }
          }

          const next = queueRef.current.shift();
          if (!next) {
            break;
          }

          if (next.kind === 'line' && next.speed > 0) {
            const dist = Math.hypot(next.x2 - next.x1, next.y2 - next.y1);
            if (dist < 0.01) {
              applyInstantCommand(next);
              opsProcessed += 1;
              continue;
            }
            activeLineRef.current = { cmd: next, distance: dist, traveled: 0 };
            continue;
          }

          applyInstantCommand(next);
          opsProcessed += 1;

          // If this was a non-instant move/dot/stamp, yield frame unless speed === 0.
          if ('speed' in next && next.speed > 0 && next.kind !== 'turtle_state') {
            if (frameBudgetPx >= 0 && frameBudgetPx <= 0) {
              break;
            }
          }
        }

        renderScene();

        if (queueRef.current.length > 0 || activeLineRef.current !== null) {
          rafIdRef.current = requestAnimationFrame(tickPlayback);
        } else {
          rafIdRef.current = null;
          lastTimeRef.current = 0;
          setPlaying(false);
        }
      },
      [applyInstantCommand, renderScene, setPlaying],
    );

    const startLoopIfNeeded = useCallback(() => {
      if (rafIdRef.current === null && (queueRef.current.length > 0 || activeLineRef.current !== null)) {
        setPlaying(true);
        lastTimeRef.current = performance.now();
        rafIdRef.current = requestAnimationFrame(tickPlayback);
      }
    }, [setPlaying, tickPlayback]);

    const stopPlayback = useCallback(() => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      queueRef.current = [];
      activeLineRef.current = null;
      lastTimeRef.current = 0;
      setPlaying(false);
      renderScene();
    }, [renderScene, setPlaying]);

    const reset = useCallback(() => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      queueRef.current = [];
      activeLineRef.current = null;
      sceneRef.current = [];
      turtlesRef.current.clear();
      bgColorRef.current = '#ffffff';
      lastTimeRef.current = 0;
      setCanvasTitle('');
      setPlaying(false);
      renderScene();
    }, [renderScene, setPlaying]);

    useImperativeHandle(
      ref,
      () => ({
        enqueue(commands: GraphicsCommand[]) {
          if (commands.length === 0) return;
          queueRef.current.push(...commands);
          startLoopIfNeeded();
        },
        stopPlayback,
        reset,
      }),
      [reset, startLoopIfNeeded, stopPlayback],
    );

    // Resize canvas crisply with DPR whenever stage container resizes.
    useEffect(() => {
      const stage = stageRef.current;
      const canvas = canvasRef.current;
      if (!stage || !canvas) return;

      let frameId: number | null = null;
      const syncSize = () => {
        const rect = stage.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.round(rect.width * dpr);
        canvas.height = Math.round(rect.height * dpr);
        renderScene();
      };

      syncSize();
      const observer = new ResizeObserver(() => {
        if (frameId !== null) cancelAnimationFrame(frameId);
        frameId = requestAnimationFrame(syncSize);
      });
      observer.observe(stage);
      return () => {
        if (frameId !== null) cancelAnimationFrame(frameId);
        observer.disconnect();
      };
    }, [isVisible, renderScene]);

    useEffect(() => {
      return () => {
        if (rafIdRef.current !== null) {
          cancelAnimationFrame(rafIdRef.current);
        }
      };
    }, []);

    const handleSavePng = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const url = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = url;
      link.download = 'drawing.png';
      document.body.appendChild(link);
      link.click();
      link.remove();
    };

    const handleClearClick = () => {
      reset();
      onClearScene?.();
    };

    return (
      <div
        className={`graphics-panel${isVisible ? ' is-visible' : ''}`}
        aria-hidden={!isVisible}
      >
        <div className="graphics-toolbar">
          <span className="graphics-title">{canvasTitle || 'Canvas'}</span>
          <div className="graphics-speed-control" title={`Speed: ${speedMultiplier}x`}>
            <div
              className="m3-slider graphics-speed-slider"
              style={{ '--slider-pct': `${((speedMultiplier - 0.25) / (4 - 0.25)) * 100}%` } as React.CSSProperties}
            >
              <div className="m3-slider-track-left" aria-hidden="true" />
              <div className="m3-slider-track-right" aria-hidden="true" />
              <div className="m3-slider-thumb" aria-hidden="true" />
              <input
                type="range"
                className="m3-slider-input"
                min={0.25}
                max={4}
                step={0.25}
                value={speedMultiplier}
                aria-label="Turtle playback speed"
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setSpeedMultiplier(next);
                  speedMultiplierRef.current = next;
                }}
              />
            </div>
          </div>
          <div className="graphics-actions">
            <button
              type="button"
              className="graphics-icon-btn icon-btn-delete"
              onClick={handleSavePng}
              aria-label="Save as PNG"
              title="Save as PNG"
              tabIndex={isVisible ? 0 : -1}
            >
              <span className="material-symbols-outlined" aria-hidden="true">download</span>
            </button>
            <button
              type="button"
              className="graphics-icon-btn icon-btn-delete"
              onClick={handleClearClick}
              aria-label="Clear canvas"
              title="Clear canvas"
              tabIndex={isVisible ? 0 : -1}
            >
              <span className="material-symbols-outlined" aria-hidden="true">delete</span>
            </button>
          </div>
        </div>
        <div ref={stageRef} className="graphics-stage">
          <canvas ref={canvasRef} className="graphics-canvas" aria-label="Drawing canvas" />
        </div>
      </div>
    );
  },
);
