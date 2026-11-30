import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface ViewportTransform {
  scale: number;
  tx: number;
  ty: number;
}

interface UseViewportTransformOptions {
  visible: boolean;
  worldW: number;
  worldH: number;
  onTap: (clientX: number, clientY: number) => void;
  onHoverMove?: (clientX: number, clientY: number) => void;
  onClearHover?: () => void;
}

export function useViewportTransform({
  visible,
  worldW,
  worldH,
  onTap,
  onHoverMove,
  onClearHover,
}: UseViewportTransformOptions) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [view, setView] = useState<ViewportTransform>({ scale: 1, tx: 0, ty: 0 });
  const hasFittedSizeRef = useRef<string>('');

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const gestureRef = useRef<{
    movedDist: number;
    startView: ViewportTransform;
    startSingle?: { x: number; y: number };
    startPinchDist?: number;
    startPinchMid?: { x: number; y: number };
  } | null>(null);

  const fitToScreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const s = Math.min(rect.width / worldW, rect.height / worldH) * 0.96;
    const tx = (rect.width - worldW * s) / 2;
    const ty = (rect.height - worldH * s) / 2;
    setView({ scale: s, tx, ty });
  }, [worldW, worldH]);

  useEffect(() => {
    if (!visible) return;
    const key = `${worldW}x${worldH}`;
    if (hasFittedSizeRef.current !== key) {
      hasFittedSizeRef.current = key;
      fitToScreen();
    }
  }, [visible, worldW, worldH, fitToScreen]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const rect = el.getBoundingClientRect();
      const key = `${worldW}x${worldH}`;
      if (rect.width > 10 && rect.height > 10 && hasFittedSizeRef.current !== key) {
        hasFittedSizeRef.current = key;
        fitToScreen();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [worldW, worldH, fitToScreen]);

  const zoomAt = useCallback((factor: number, clientX: number, clientY: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;

    setView((prev) => {
      const nextScale = Math.max(0.25, Math.min(4.5, prev.scale * factor));
      const ratio = nextScale / prev.scale;
      return {
        scale: nextScale,
        tx: px - (px - prev.tx) * ratio,
        ty: py - (py - prev.ty) * ratio,
      };
    });
  }, []);

  const zoomByCenter = useCallback(
    (factor: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      zoomAt(factor, rect.left + rect.width / 2, rect.top + rect.height / 2);
    },
    [zoomAt],
  );

  // Keyboard zoom shortcuts: +, -, 0
  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === '=' || e.key === '+') {
        e.preventDefault();
        zoomByCenter(1.19);
      } else if (e.key === '-') {
        e.preventDefault();
        zoomByCenter(0.84);
      } else if (e.key === '0') {
        e.preventDefault();
        fitToScreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, zoomByCenter, fitToScreen]);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    zoomAt(factor, e.clientX, e.clientY);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = containerRef.current;
    if (!el) return;
    if ((e.target as HTMLElement).closest('[data-hud="true"]')) return;

    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    const pts = Array.from(pointersRef.current.values());
    if (pts.length === 1) {
      gestureRef.current = {
        movedDist: 0,
        startView: { ...view },
        startSingle: { x: pts[0].x, y: pts[0].y },
      };
    } else if (pts.length === 2) {
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
      const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      gestureRef.current = {
        movedDist: 999,
        startView: { ...view },
        startPinchDist: dist,
        startPinchMid: mid,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointersRef.current.size === 0 && e.pointerType === 'mouse') {
      onHoverMove?.(e.clientX, e.clientY);
      return;
    }

    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const g = gestureRef.current;
    const el = containerRef.current;
    if (!g || !el) return;

    const pts = Array.from(pointersRef.current.values());
    if (pts.length === 1 && g.startSingle) {
      const dx = pts[0].x - g.startSingle.x;
      const dy = pts[0].y - g.startSingle.y;
      g.movedDist = Math.max(g.movedDist, Math.hypot(dx, dy));
      if (g.movedDist > 4) {
        onClearHover?.();
        setView({
          scale: g.startView.scale,
          tx: g.startView.tx + dx,
          ty: g.startView.ty + dy,
        });
      }
    } else if (pts.length >= 2 && g.startPinchDist && g.startPinchMid) {
      const rect = el.getBoundingClientRect();
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
      const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };

      const nextScale = Math.max(
        0.25,
        Math.min(4.5, g.startView.scale * (dist / g.startPinchDist)),
      );
      const ratio = nextScale / g.startView.scale;
      const sx = g.startPinchMid.x - rect.left;
      const sy = g.startPinchMid.y - rect.top;
      const mx = mid.x - rect.left;
      const my = mid.y - rect.top;

      setView({
        scale: nextScale,
        tx: mx - (sx - g.startView.tx) * ratio,
        ty: my - (sy - g.startView.ty) * ratio,
      });
    }
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-hud="true"]')) {
      pointersRef.current.delete(e.pointerId);
      return;
    }

    const wasTap =
      pointersRef.current.size === 1 &&
      gestureRef.current &&
      gestureRef.current.movedDist <= 6;

    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size === 1) {
      const remaining = Array.from(pointersRef.current.values())[0];
      gestureRef.current = {
        movedDist: 999,
        startView: { ...view },
        startSingle: { x: remaining.x, y: remaining.y },
      };
    } else if (pointersRef.current.size === 0) {
      if (wasTap) {
        onTap(e.clientX, e.clientY);
      }
      gestureRef.current = null;
    }
  };

  return {
    containerRef,
    view,
    fitToScreen,
    zoomByCenter,
    handleWheel,
    handlePointerDown,
    handlePointerMove,
    handlePointerUpOrCancel,
  };
}
