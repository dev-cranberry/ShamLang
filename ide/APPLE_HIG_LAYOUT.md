# Apple Human Interface Guidelines — Layout (ShamLang IDE)

Reference: [Apple Human Interface Guidelines — Layout](https://developer.apple.com/design/human-interface-guidelines/layout)

This document defines the layout rules for **ShamLang IDE** across all components, panels, headers, and responsive breakpoints.

---

## 1. Visual Hierarchy
- **Top-to-bottom, leading-to-trailing flow**: Place primary identity (`ShamLang` wordmark) and navigation (open file tabs) at the leading edge of the top bar, and primary actions (`Run`, `Step`, `Stop`, `Settings`) at the trailing edge or primary panel headers.
- **Logical CSS properties**: Use `inline-size`, `block-size`, `padding-inline`, `padding-block`, `margin-inline`, and `text-align: start` so layouts adapt cleanly across directions.
- **Prioritize primary content**: The code editor and output/graphics panels occupy the main `1fr` workspace row; secondary controls stay compact in headers and popovers.

## 2. Alignment & Indentation
- **Consistent baselines**: Align controls within a bar using `display: flex; align-items: center;` (e.g. `.run-actions`, `.arche-header`).
- **Uniform control heights**: Pair sibling controls in the same toolbar at matching heights (e.g. `32px` pill action buttons alongside `32px × 32px` circular icon buttons).
- **Deliberate indentation**: Use indentation only to communicate parent-child or subordinate relationships (such as nested settings rows, variable scopes, and code blocks).

## 3. Grouping & Concentricity
- **Group related items**: Use negative space (`--space-2` to `--space-5`), subtle surface containers (`--color-surface`), and `1.5px` hairline separators (`--color-border`) to associate related controls without visual clutter.
- **Concentric Apple Squircle Radii**:
  - Outer containers (panels, popovers): `--card-radius: 24px` with `corner-shape: squircle`.
  - Inner padding: `--card-padding: 8px`.
  - Inner controls: `--inner-radius: calc(var(--card-radius) - var(--card-padding))` (`16px`) with `corner-shape: squircle`.
  - Action pills (`Run`, `Step`, `Stop`): `border-radius: 9999px`.
  - Icon buttons (`Copy`, `Clear`): `border-radius: 50%` with equal width and height.

## 4. Progressive Disclosure
- Keep the main workspace uncluttered by placing secondary options (theme, font size, file import/export, examples) inside the Settings popover and contextual panels.
- Reveal step-through controls, variables, and graphics stage only when relevant or toggled.

## 5. Adaptability & Viewport Containment
- **Never exceed viewport width**: The root shell (`.arche-shell`) must lock to `grid-template-columns: minmax(0, 1fr); inline-size: 100%; max-inline-size: 100vw; overflow-x: hidden;`.
- **Graceful tab condensation**: When open tabs exceed available header space, tabs must condense proportionally (`flex: 0 1 auto; min-inline-size: 0;`) with ellipsis truncation rather than expanding the page width.
- **Safe areas**: Respect device safe areas with `env(safe-area-inset-left, 0px)` and `env(safe-area-inset-right, 0px)`.
- **Minimum target size**: Maintain accessible hit targets (`--target-size`) for interactive controls, especially on touch and compact viewports.
