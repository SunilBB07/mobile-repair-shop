import { useEffect, useRef, useState } from 'react';
import { Button } from './ui';

/** Customer signature on screen — canvas based, touch + mouse */
export function SignaturePad({
  value, onChange,
}: {
  value?: string | null;
  onChange: (dataUrl: string | null) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [hasContent, setHasContent] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    // DPR-aware sizing
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(dpr, dpr);
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#0f172a';
    }
  }, []);

  // existing signature (view mode)
  useEffect(() => {
    if (value) {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx && !hasContent) {
        const img = new Image();
        img.onload = () => {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        };
        img.src = value;
      }
    }
  }, [value, hasContent]);

  const pos = (e: PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const start = (e: React.PointerEvent) => {
    e.preventDefault();
    drawing.current = true;
    last.current = pos(e.nativeEvent);
    canvasRef.current!.setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    if (!drawing.current) return;
    e.preventDefault();
    const ctx = canvasRef.current!.getContext('2d');
    if (!ctx || !last.current) return;
    const p = pos(e.nativeEvent);
    ctx.beginPath();
    ctx.moveTo(last.current.x, last.current.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    last.current = p;
    setHasContent(true);
  };
  const end = () => {
    if (drawing.current) {
      drawing.current = false;
      last.current = null;
      const canvas = canvasRef.current;
      if (canvas && hasContent) onChange(canvas.toDataURL('image/jpeg', 0.8));
    }
  };

  const clear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasContent(false);
    onChange(null);
  };

  return (
    <div>
      <div className="rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 overflow-hidden touch-none">
        <canvas
          ref={canvasRef}
          className="w-full h-44 block"
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={end}
          onPointerLeave={end}
        />
      </div>
      <div className="flex justify-end mt-2">
        <Button type="button" size="sm" variant="secondary" onClick={clear}>Signature mittaein</Button>
      </div>
    </div>
  );
}
