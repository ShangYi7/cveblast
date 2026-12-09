import { useCallback, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from 'react';

export interface ViewportTransform {
  x: number;
  y: number;
  scale: number;
}

const MIN_SCALE = 0.25;
const MAX_SCALE = 2.4;
// 確保首屏 Fit-to-View 維持清楚可讀的字級比例，絕不因高圖譜被迫壓縮至 25% 芝麻字
const READABLE_FIT_MIN_SCALE = 0.68;

function clampScale(s: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, s));
}

/**
 * 拓樸畫布平移與縮放鏡頭控制：支援拖曳平移、滑鼠游標中心縮放、可讀優先 Fit-to-View 與節點聚焦置中
 */
export function useCanvasViewport() {
  const [transform, setTransform] = useState<ViewportTransform>({ x: 16, y: 14, scale: 0.85 });
  const [dragging, setDragging] = useState<boolean>(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragOriginRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const fitToBounds = useCallback((bounds: { width: number; height: number }) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const padX = 16;
    const padTop = 44; // 預留頂部模擬生效橫幅緩衝空間，浮現時不遮擋第一排節點
    const padBottom = 68; // 避開底部圖例與控制列
    const availW = Math.max(220, rect.width - padX * 2);
    const availH = Math.max(200, rect.height - padTop - padBottom);

    const scaleX = availW / bounds.width;
    const scaleY = availH / bounds.height;
    const rawFit = Math.min(scaleX, scaleY, 1.02);

    // 優先維持可讀比例並盡量讓水平全欄在首屏一次可見；若展開後垂直過高則靠上對齊風險焦點區
    const preferredScale = Math.min(scaleX, 1.02);
    const fitScale = clampScale(
      rawFit >= READABLE_FIT_MIN_SCALE
        ? rawFit
        : Math.max(READABLE_FIT_MIN_SCALE, Math.min(preferredScale, 0.88)),
    );

    const scaledW = bounds.width * fitScale;
    const scaledH = bounds.height * fitScale;
    const offsetX = scaledW <= availW ? Math.round((rect.width - scaledW) / 2) : padX;
    const offsetY = scaledH <= availH ? Math.round(padTop + (availH - scaledH) / 2) : padTop;

    setTransform({ x: offsetX, y: offsetY, scale: Number(fitScale.toFixed(3)) });
  }, []);

  const zoomBy = useCallback((factor: number) => {
    const el = containerRef.current;
    setTransform((prev) => {
      const nextScale = clampScale(Number((prev.scale * factor).toFixed(3)));
      if (!el) return { ...prev, scale: nextScale };
      const rect = el.getBoundingClientRect();
      const cx = rect.width / 2;
      const cy = rect.height / 2;
      const worldX = (cx - prev.x) / prev.scale;
      const worldY = (cy - prev.y) / prev.scale;
      return {
        x: Math.round(cx - worldX * nextScale),
        y: Math.round(cy - worldY * nextScale),
        scale: nextScale,
      };
    });
  }, []);

  const focusPoint = useCallback((worldX: number, worldY: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setTransform((prev) => {
      const nextScale = Math.max(prev.scale, 0.9);
      return {
        x: Math.round(rect.width / 2 - worldX * nextScale),
        y: Math.round(rect.height / 2 - worldY * nextScale),
        scale: nextScale,
      };
    });
  }, []);

  const onWheel = useCallback((event: ReactWheelEvent<HTMLDivElement>) => {
    event.preventDefault();
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();

    // 按住 Ctrl/Meta（或觸控板捏合）時縮放；一般滾輪在圖譜較高時支援上下平移，按 Shift 則水平平移，同時仍保留縮放鍵與 Ctrl+滾輪
    if (event.ctrlKey || event.metaKey) {
      const mx = event.clientX - rect.left;
      const my = event.clientY - rect.top;
      const factor = event.deltaY < 0 ? 1.12 : 0.89;
      setTransform((prev) => {
        const nextScale = clampScale(Number((prev.scale * factor).toFixed(3)));
        const worldX = (mx - prev.x) / prev.scale;
        const worldY = (my - prev.y) / prev.scale;
        return {
          x: Math.round(mx - worldX * nextScale),
          y: Math.round(my - worldY * nextScale),
          scale: nextScale,
        };
      });
      return;
    }

    // 一般滑鼠滾輪垂直／水平平移畫布（直覺瀏覽深層或長列節點）
    const dx = event.shiftKey ? -event.deltaY : -event.deltaX;
    const dy = event.shiftKey ? 0 : -event.deltaY;
    setTransform((prev) => ({
      ...prev,
      x: Math.round(prev.x + dx * 0.85),
      y: Math.round(prev.y + dy * 0.85),
    }));
  }, []);

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('[data-interactive-node="true"]') || target?.closest('button')) {
        return;
      }
      if (event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      dragOriginRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        origX: transform.x,
        origY: transform.y,
      };
      setDragging(true);
    },
    [transform.x, transform.y],
  );

  const onPointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragOriginRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    setTransform((prev) => ({
      ...prev,
      x: Math.round(drag.origX + dx),
      y: Math.round(drag.origY + dy),
    }));
  }, []);

  const onPointerUp = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragOriginRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragOriginRef.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }, []);

  return {
    containerRef,
    transform,
    dragging,
    fitToBounds,
    zoomBy,
    focusPoint,
    onWheel,
    onPointerDown,
    onPointerMove,
    onPointerUp,
  };
}
