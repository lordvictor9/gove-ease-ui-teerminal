/**
 * Pure, deterministic math helpers for pointer-reactive 3D card tilt,
 * scroll reading progress, and smooth numeric count-up easing.
 */

export interface TiltResult {
  rotateX: number;
  rotateY: number;
  glowX: number;
  glowY: number;
}

/**
 * Computes subtle 3D perspective tilt angles (in degrees) and spotlight coordinates (0–100%)
 * from a pointer position relative to an element's bounding box.
 */
export function computeTiltTransform(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  maxDeg = 5
): TiltResult {
  if (rect.width <= 0 || rect.height <= 0) {
    return { rotateX: 0, rotateY: 0, glowX: 50, glowY: 50 };
  }

  const clampedX = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  const clampedY = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));

  // Center is (0.5, 0.5). Moving right tilts +rotateY; moving down tilts -rotateX.
  const rotateY = Number(((clampedX - 0.5) * 2 * maxDeg).toFixed(2));
  const rotateX = Number(((0.5 - clampedY) * 2 * maxDeg).toFixed(2));

  return {
    rotateX,
    rotateY,
    glowX: Number((clampedX * 100).toFixed(1)),
    glowY: Number((clampedY * 100).toFixed(1)),
  };
}

/**
 * Computes normalized vertical scroll progress in the range [0, 1].
 */
export function computeScrollProgress(
  scrollY: number,
  scrollHeight: number,
  innerHeight: number
): number {
  const maxScroll = scrollHeight - innerHeight;
  if (maxScroll <= 0) return 0;
  const raw = scrollY / maxScroll;
  return Math.max(0, Math.min(1, Number(raw.toFixed(4))));
}

/**
 * Cubic ease-out curve for crisp, natural numeric roll-ups.
 */
export function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

export interface GuideSectionTarget {
  id: string;
  label: string;
  top: number;
}

export interface NextGuideTarget {
  id: string;
  label: string;
  direction: 'down' | 'up';
}

/**
 * Determines the next logical section for the floating guiding arrow based on current scrollY.
 * Once past the last section, cleanly flips direction to guide the citizen back to the top.
 */
export function getNextGuideSection(
  scrollY: number,
  sections: ReadonlyArray<GuideSectionTarget>,
  headerOffset = 170
): NextGuideTarget {
  if (sections.length === 0) {
    return { id: 'top', label: 'Back to Top', direction: 'up' };
  }

  const ordered = [...sections].sort((a, b) => a.top - b.top);
  const threshold = scrollY + headerOffset + 48;

  for (const sec of ordered) {
    if (sec.top > threshold) {
      return { id: sec.id, label: sec.label, direction: 'down' };
    }
  }

  return { id: 'top', label: 'Back to Top', direction: 'up' };
}

