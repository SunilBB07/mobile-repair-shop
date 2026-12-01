import { useRef, useState } from 'react';
import { Field, Button } from './ui';
import { patternError, pinError } from '../lib/validation';

const DOTS = Array.from({ length: 9 }, (_, i) => i);

/** Set or view a 3×3 unlock pattern or PIN; reveal requires an authenticated user. */
export function LockPattern({
  mode = 'pattern',
  value,
  onSet,
  label = 'Device lock pattern / PIN',
}: {
  mode?: 'pattern' | 'pin';
  value?: string | null;
  onSet: (v: string) => void;
  label?: string;
}) {
  const [selected, setSelected] = useState<number[]>([]);
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [reveal, setReveal] = useState(false);
  const dragging = useRef(false);

  // view mode: the value already exists
  const hasValue = !!value;

  const reset = () => {
    setSelected([]);
    setPin('');
    setError(null);
  };

  const chooseDot = (i: number) => {
    if (selected.includes(i)) return;
    setSelected((prev) => [...prev, i]);
    setError(null);
  };

  const finishPattern = () => {
    if (selected.length === 0) return;
    const err = patternError(selected.map(String));
    if (err) {
      setError(err);
      reset();
      return;
    }
    onSet(selected.map(String).join('-'));
    reset();
  };

  const savePin = () => {
    const err = pinError(pin);
    if (err) {
      setError(err);
      return;
    }
    onSet(pin);
    setPin('');
  };

  const displayPattern = (v: string) => {
    if (mode === 'pin') return v;
    return v.split('-').map((d) => `${+d + 1}`).join(' → ');
  };

  if (hasValue && !reveal) {
    return (
      <Field label={label}>
        <div className="flex items-center gap-3">
          <span className="font-mono text-lg tracking-widest text-slate-600">{'•'.repeat(Math.min(value!.length, 9))}</span>
          <Button size="sm" variant="secondary" type="button" onClick={() => setReveal(true)}>Dekhaein</Button>
        </div>
      </Field>
    );
  }

  if (hasValue && reveal) {
    return (
      <Field label={label}>
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3">
          <p className="font-mono text-lg font-bold text-amber-700">{displayPattern(value!)}</p>
        </div>
        <div className="flex justify-end mt-2">
          <Button size="sm" variant="secondary" type="button" onClick={() => setReveal(false)}>Mask</Button>
        </div>
      </Field>
    );
  }

  if (mode === 'pin') {
    return (
      <Field label={label} error={error} hint="4-6 digits">
        <input
          className="input font-mono tracking-widest"
          type="password"
          inputMode="numeric"
          placeholder="Enter PIN"
          value={pin}
          maxLength={6}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
          onBlur={savePin}
        />
      </Field>
    );
  }

  return (
    <Field label={label} error={error} hint="Draw a pattern on the 3x3 grid — at least 4 dots">
      <div
        className="relative w-56 h-56 mx-auto rounded-2xl bg-slate-50 border border-slate-200 touch-none select-none"
        onPointerDown={() => { dragging.current = true; }}
        onPointerUp={() => { if (dragging.current) { dragging.current = false; finishPattern(); } }}
      >
        {/* connecting lines */}
        <svg className="absolute inset-0 w-full h-full pointer-events-none">
          {selected.length > 1 && selected.map((s, i) => {
            const next = selected[i + 1];
            if (next === undefined) return null;
            return (
              <line
                key={i}
                x1={(s % 3 + 0.5) * (100 / 3)} y1={(Math.floor(s / 3) + 0.5) * (100 / 3)}
                x2={(next % 3 + 0.5) * (100 / 3)} y2={(Math.floor(next / 3) + 0.5) * (100 / 3)}
                stroke="#0d9488" strokeWidth="6" strokeLinecap="round"
              />
            );
          })}
        </svg>
        {DOTS.map((i) => {
          const x = (i % 3 + 0.5) * (100 / 3);
          const y = (Math.floor(i / 3) + 0.5) * (100 / 3);
          const active = selected.includes(i);
          return (
            <div
              key={i}
              className={`absolute w-12 h-12 -ml-6 -mt-6 rounded-full flex items-center justify-center transition ${active ? 'bg-brand-600' : 'bg-white border-2 border-slate-300'}`}
              style={{ left: `${x}%`, top: `${y}%` }}
              onPointerDown={() => chooseDot(i)}
            >
              <span className={`font-bold ${active ? 'text-white' : 'text-slate-400'}`}>{i + 1}</span>
            </div>
          );
        })}
      </div>
      <div className="flex justify-end mt-2">
        <Button size="sm" variant="secondary" type="button" onClick={reset}>Pattern mittaein</Button>
      </div>
    </Field>
  );
}
