import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Move, ZoomIn, ZoomOut, RotateCcw, Check } from 'lucide-react';
import { Modal } from './Modal';

interface HeroImageCropperModalProps {
  open: boolean;
  imageSrc: string | null;
  isEn: boolean;
  onCancel: () => void;
  onApply: (croppedDataUrl: string) => void;
}

export const HeroImageCropperModal: React.FC<HeroImageCropperModalProps> = ({
  open,
  imageSrc,
  isEn,
  onCancel,
  onApply,
}) => {
  const viewportRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  const [viewportSize, setViewportSize] = useState({ w: 480, h: 300 });
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    if (!open) return;
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setNaturalSize(null);
  }, [open, imageSrc]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el || !open) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewportSize({ w: rect.width, h: rect.height });
      }
    };
    updateSize();

    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [open]);

  const computeGeometry = useCallback(
    (z: number, rawOffset: { x: number; y: number }) => {
      if (!naturalSize) {
        return { dispW: viewportSize.w, dispH: viewportSize.h, left: 0, top: 0, clampedX: 0, clampedY: 0 };
      }
      const baseScale = Math.max(viewportSize.w / naturalSize.w, viewportSize.h / naturalSize.h);
      const effectiveScale = baseScale * z;
      const dispW = naturalSize.w * effectiveScale;
      const dispH = naturalSize.h * effectiveScale;
      const maxPanX = Math.max(0, (dispW - viewportSize.w) / 2);
      const maxPanY = Math.max(0, (dispH - viewportSize.h) / 2);
      const clampedX = Math.max(-maxPanX, Math.min(maxPanX, rawOffset.x));
      const clampedY = Math.max(-maxPanY, Math.min(maxPanY, rawOffset.y));
      const left = (viewportSize.w - dispW) / 2 + clampedX;
      const top = (viewportSize.h - dispH) / 2 + clampedY;
      return { dispW, dispH, left, top, clampedX, clampedY };
    },
    [naturalSize, viewportSize]
  );

  const geom = computeGeometry(zoom, offset);

  const handleZoomChange = (nextZoom: number) => {
    const clampedZ = Math.max(1, Math.min(3, nextZoom));
    const nextGeom = computeGeometry(clampedZ, offset);
    setZoom(clampedZ);
    setOffset({ x: nextGeom.clampedX, y: nextGeom.clampedY });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!naturalSize) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: geom.clampedX,
      origY: geom.clampedY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const next = computeGeometry(zoom, {
      x: dragRef.current.origX + dx,
      y: dragRef.current.origY + dy,
    });
    setOffset({ x: next.clampedX, y: next.clampedY });
  };

  const handlePointerUp = () => {
    dragRef.current = null;
    setIsDragging(false);
  };

  const handleApplyCrop = () => {
    const img = imgRef.current;
    if (!img || !naturalSize) return;

    const outW = 960;
    const outH = 600;
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const scaleX = outW / viewportSize.w;
    const scaleY = outH / viewportSize.h;
    ctx.fillStyle = '#14162D';
    ctx.fillRect(0, 0, outW, outH);
    ctx.drawImage(
      img,
      geom.left * scaleX,
      geom.top * scaleY,
      geom.dispW * scaleX,
      geom.dispH * scaleY
    );

    const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
    onApply(dataUrl);
  };

  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={isEn ? 'Crop Focus Card Photo' : 'Atur Bagian Foto'}
      maxWidth="lg"
    >
      <div className="space-y-4">
        <p className="text-xs text-[#6A7198] dark:text-[#8E95BD] flex items-center gap-1.5">
          <Move className="w-3.5 h-3.5 shrink-0 text-[#665DF0]" />
          <span>
            {isEn
              ? 'Drag the photo to position the area you want, then adjust zoom.'
              : 'Geser foto untuk memilih bagian yang ditampilkan, lalu atur perbesaran.'}
          </span>
        </p>

        <div
          ref={viewportRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`relative w-full aspect-[16/10] rounded-2xl overflow-hidden bg-[#10142D] border-2 border-[#665DF0]/70 select-none touch-none ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          {imageSrc && (
            <img
              ref={imgRef}
              src={imageSrc}
              alt={isEn ? 'Crop preview' : 'Pratinjau crop'}
              draggable={false}
              onLoad={(e) => {
                const img = e.currentTarget;
                if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                  setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
                  setOffset({ x: 0, y: 0 });
                }
              }}
              style={
                naturalSize
                  ? {
                      position: 'absolute',
                      left: `${geom.left}px`,
                      top: `${geom.top}px`,
                      width: `${geom.dispW}px`,
                      height: `${geom.dispH}px`,
                      maxWidth: 'none',
                    }
                  : undefined
              }
              className={naturalSize ? 'pointer-events-none select-none' : 'w-full h-full object-cover opacity-50'}
            />
          )}

          {/* Subtle Rule-of-Thirds Framing Guide */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
            <div className="border-r border-b border-white/20" />
            <div className="border-r border-b border-white/20" />
            <div className="border-b border-white/20" />
            <div className="border-r border-b border-white/20" />
            <div className="border-r border-b border-white/20" />
            <div className="border-b border-white/20" />
            <div className="border-r border-white/20" />
            <div className="border-r border-white/20" />
            <div />
          </div>
        </div>

        {/* Zoom Slider Bar */}
        <div className="flex items-center gap-3 paper-well px-3.5 py-2.5">
          <button
            type="button"
            onClick={() => handleZoomChange(zoom - 0.15)}
            className="w-7 h-7 rounded-full editorial-secondary flex items-center justify-center cursor-pointer"
            aria-label={isEn ? 'Zoom out' : 'Perkecil'}
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <input
            type="range"
            min="1"
            max="3"
            step="0.02"
            value={zoom}
            onChange={(e) => handleZoomChange(Number(e.target.value))}
            aria-label={isEn ? 'Zoom level' : 'Tingkat perbesaran'}
            className="flex-1 accent-[#665DF0] cursor-pointer"
          />
          <button
            type="button"
            onClick={() => handleZoomChange(zoom + 0.15)}
            className="w-7 h-7 rounded-full editorial-secondary flex items-center justify-center cursor-pointer"
            aria-label={isEn ? 'Zoom in' : 'Perbesar'}
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <span className="text-xs font-mono font-semibold text-[#4B5174] dark:text-[#BFC4E2] w-11 text-right tabular-nums">
            {zoom.toFixed(1)}x
          </span>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setOffset({ x: 0, y: 0 });
            }}
            className="editorial-btn editorial-secondary px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
            title={isEn ? 'Reset position' : 'Reset posisi'}
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="editorial-btn editorial-secondary min-h-[38px] px-4 py-1.5 text-xs font-semibold cursor-pointer"
          >
            {isEn ? 'Cancel' : 'Batal'}
          </button>
          <button
            type="button"
            disabled={!naturalSize}
            onClick={handleApplyCrop}
            className="editorial-btn editorial-primary min-h-[38px] px-4 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{isEn ? 'Use Photo' : 'Gunakan Foto'}</span>
          </button>
        </div>
      </div>
    </Modal>
  );
};
