import { useRef, useState } from 'react';
import { AlertTriangle, Camera } from 'lucide-react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { Modal, Button, Field } from './ui';
import { imeiError } from '../lib/validation';

/** IMEI barcode scan — scan with the camera or enter manually */
export function BarcodeScanner({
  label, onResult,
}: {
  label: string;
  onResult: (imei: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlRef = useRef<{ stop: () => void } | null>(null);

  const startScan = async () => {
    setError(null);
    setScanning(true);
    try {
      const reader = new BrowserMultiFormatReader();
      const control = await reader.decodeFromVideoDevice(undefined, videoRef.current!, (result, _err) => {
        if (result) {
          const text = result.getText().replace(/\s+/g, '');
          const digits = text.replace(/\D/g, '');
          const imeiErr = imeiError(digits);
          if (imeiErr) {
            setError(imeiErr);
            return; // wrong barcode — continue scanning
          }
          controlRef.current?.stop();
          setScanning(false);
          setOpen(false);
          onResult(digits);
        }
      });
      controlRef.current = control;
    } catch {
      setError('Could not open camera — enter the IMEI manually');
      setScanning(false);
    }
  };

  const stopScan = () => {
    controlRef.current?.stop();
    controlRef.current = null;
    setScanning(false);
    setOpen(false);
  };

  return (
    <>
      <Field label={label} error={error} hint="Scan with the camera or type the 15-digit IMEI manually">
        <div className="flex gap-2">
          <input
            className="input"
            placeholder="15-digit IMEI"
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, '').slice(0, 15);
              e.target.value = v;
              setError(imeiError(v));
              if (v.length === 15 && !imeiError(v)) onResult(v);
            }}
          />
          <Button type="button" variant="secondary" className="shrink-0 self-stretch !px-4 min-h-[48px]" onClick={() => setOpen(true)}><Camera size={24} className="inline" /> Scan</Button>
        </div>
      </Field>

      {open && (
        <Modal title="Scan IMEI with camera" onClose={stopScan}>
          <div className="relative bg-black rounded-xl overflow-hidden">
            <video ref={videoRef} className="w-full max-h-[60vh] mx-auto" playsInline muted />
            {scanning && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="w-48 h-8 border-2 border-white/80 rounded-lg animate-pulse" />
              </div>
            )}
          </div>
          {error && <p className="text-sm text-rose-600 font-semibold mt-3"><AlertTriangle size={16} className="inline" /> {error}</p>}
          <p className="text-xs text-slate-500 mt-3">The barcode must contain an IMEI (15 digits + Luhn valid).</p>
          <div className="flex gap-2 mt-4">
            <Button className="w-full" onClick={startScan} disabled={scanning}>{scanning ? 'Scanning…' : 'Start scan'}</Button>
            <Button variant="secondary" className="w-full" onClick={stopScan}>Close</Button>
          </div>
        </Modal>
      )}
    </>
  );
}
