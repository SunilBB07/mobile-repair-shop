import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Camera, X } from 'lucide-react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import type { IScannerControls } from '@zxing/browser';
import { Button } from './ui';

/** Item barcode scanner: raw EAN, Code 128, QR or other ZXing-supported text. */
export function ScanButton({ onResult }: { onResult: (text: string) => void }) {
  const [session, setSession] = useState<string | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => {
    setSession(null);
    triggerRef.current?.focus();
  }, []);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label="Scan barcode"
        title="Scan barcode"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-brand-700 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        onClick={() => {
          const marker = crypto.randomUUID();
          // Push once per tap, not in an effect (React StrictMode replays effects).
          window.history.pushState({ ...window.history.state, itemBarcodeCamera: marker }, '');
          setSession(marker);
        }}
      >
        <Camera size={20} aria-hidden="true" />
      </button>
      {session && <BarcodeCamera marker={session} onClose={close} onResult={onResult} />}
    </>
  );
}

function BarcodeCamera({ marker, onClose, onResult }: { marker: string; onClose: () => void; onResult: (text: string) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [scanning, setScanning] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const closingRef = useRef(false);
  const resultRef = useRef<string | null>(null);
  const callbacksRef = useRef({ onClose, onResult });
  callbacksRef.current = { onClose, onResult };

  const stop = useCallback(() => {
    controlsRef.current?.stop();
    controlsRef.current = null;
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const dismiss = useCallback((text?: string) => {
    if (closingRef.current) return;
    closingRef.current = true;
    resultRef.current = text ?? null;
    stop();
    // Pop the modal's history entry before navigating to a matched item.
    if (window.history.state?.itemBarcodeCamera === marker) {
      window.history.back();
    } else {
      callbacksRef.current.onClose();
      if (text !== undefined) callbacksRef.current.onResult(text);
    }
  }, [marker, stop]);

  useEffect(() => {
    const onBack = () => {
      closingRef.current = true;
      stop();
      callbacksRef.current.onClose();
      const result = resultRef.current;
      resultRef.current = null;
      if (result !== null) callbacksRef.current.onResult(result);
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismiss();
    };
    window.addEventListener('popstate', onBack);
    window.addEventListener('keydown', onEscape);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.focus();
    return () => {
      stop();
      window.removeEventListener('popstate', onBack);
      window.removeEventListener('keydown', onEscape);
      document.body.style.overflow = previousOverflow;
    };
  }, [dismiss, stop]);

  useEffect(() => {
    let active = true;
    setError(null);
    setScanning(false);
    const start = async () => {
      try {
        // Skip the discarded initial effect in development StrictMode.
        await Promise.resolve();
        if (!active || closingRef.current) return;
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('CameraUnavailable');
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' } },
        });
        // Permission may resolve after Cancel, Back, navigation or unmount.
        if (!active || closingRef.current) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }
        streamRef.current = stream;
        setScanning(true);
        const reader = new BrowserMultiFormatReader();
        const controls = await reader.decodeFromStream(stream, videoRef.current!, (result, _error, control) => {
          if (!result || !active || closingRef.current) return;
          control.stop();
          dismiss(result.getText()); // Preserve the original text; this is not an IMEI field.
        });
        if (!active || closingRef.current) controls.stop();
        else controlsRef.current = controls;
      } catch (cause) {
        if (!active || closingRef.current) return;
        stop();
        setScanning(false);
        const name = cause instanceof Error ? cause.name : '';
        setError(name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError'
          ? 'Camera access was denied. Allow camera access in your browser settings, then try again, or cancel and search by typing.'
          : 'Could not open the camera. Check that it is available and this page uses HTTPS, or cancel and search by typing.');
      }
    };
    void start();
    return () => { active = false; stop(); };
  }, [attempt, dismiss, stop]);

  return createPortal(
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="barcode-camera-title"
      tabIndex={-1}
      className="fixed inset-0 z-[100] flex h-[100dvh] min-w-0 flex-col bg-white outline-none"
      onKeyDown={event => {
        if (event.key !== 'Tab') return;
        const buttons = dialogRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
        if (!buttons?.length) return;
        const first = buttons[0];
        const last = buttons[buttons.length - 1];
        if (event.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) {
          event.preventDefault(); last.focus();
        } else if (!event.shiftKey && (document.activeElement === last || document.activeElement === dialogRef.current)) {
          event.preventDefault(); first.focus();
        }
      }}
    >
      <header className="flex shrink-0 items-center justify-between border-b border-ink-200 px-4 py-3">
        <h2 id="barcode-camera-title" className="text-lg font-bold">Scan barcode</h2>
        <button type="button" aria-label="Close barcode scanner" className="flex h-10 w-10 items-center justify-center rounded-lg" onClick={() => dismiss()}><X size={22} /></button>
      </header>
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-black">
        <video ref={videoRef} className="h-full w-full object-contain" playsInline muted aria-label="Barcode camera preview" />
        {scanning && <div className="pointer-events-none absolute h-32 w-64 max-w-[80%] rounded-xl border-2 border-white/80" />}
      </div>
      <div className="shrink-0 space-y-3 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {error ? <p role="alert" className="text-sm text-rose-700"><AlertTriangle size={16} className="mr-1 inline" />{error}</p>
          : <p role="status" className="text-sm text-ink-500">{scanning ? 'Point the camera at an item barcode or QR code.' : 'Opening camera…'}</p>}
        <div className="flex gap-2">
          {error && <Button type="button" className="flex-1" onClick={() => setAttempt(value => value + 1)}>Try again</Button>}
          <Button type="button" variant="secondary" className="flex-1" onClick={() => dismiss()}>Cancel</Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
