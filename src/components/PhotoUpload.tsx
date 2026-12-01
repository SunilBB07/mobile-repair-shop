import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Camera, X } from 'lucide-react';
import { compressImage } from '../lib/supabase';
import { photoSrc, getDataApi } from '../lib/data';
import type { Job } from '../lib/types';

/** Private bucket photo — thumbnail ke liye signed URL ya mock data URL */
export function JobPhoto({ job, idx }: { job: Job; idx: number }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    photoSrc(job, idx).then(setSrc).catch(() => {});
  }, [job, idx]);
  if (!src) return <div className="w-24 h-24 skeleton" />;
  return <img src={src} alt="device photo" className="w-24 h-24 object-cover rounded-xl border border-slate-200" />;
}

/** Up to 6 device photos — compress in browser, upload to private storage */
export function PhotoUpload({
  jobId, photos, onChange,
}: {
  jobId: string;
  photos: string[];
  onChange: (paths: string[]) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addFiles = async (files: FileList | null) => {
    if (!files || !files.length) return;
    setBusy(true);
    setError(null);
    try {
      const remaining = 6 - photos.length;
      const toAdd = Array.from(files).slice(0, remaining);
      if (toAdd.length < files.length) setError('Up to 6 photos');
      for (const file of toAdd) {
        if (!file.type.startsWith('image/')) continue;
        const dataUrl = await compressImage(file);
        const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
        const path = await getDataApi().uploadPhoto(jobId, dataUrl, name);
        onChange([...photos, path]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Photo upload failed');
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const remove = (idx: number) => {
    const path = photos[idx];
    onChange(photos.filter((_, i) => i !== idx));
    if (path.startsWith('job-photos/')) {
      getDataApi().deletePhoto(path).catch(() => {});
    }
  };

  return (
    <div>
      <div className="flex flex-wrap gap-3">
        {photos.map((_, idx) => (
          <div key={idx} className="relative">
            <JobPhoto job={{ photos, id: jobId } as Job} idx={idx} />
            <button
              onClick={() => remove(idx)}
              className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-rose-600 text-white text-sm flex items-center justify-center shadow-md"
            ><X size={18} className="inline" /></button>
          </div>
        ))}
        {photos.length < 6 && (
          <button
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            className="w-24 h-24 rounded-xl border-2 border-dashed border-slate-300 flex flex-col items-center justify-center text-slate-400 gap-1"
          >
            <span className="text-2xl"><Camera size={24} className="inline" /></span>
            <span className="text-xs font-semibold">{busy ? 'Upload...' : `+${6 - photos.length}`}</span>
          </button>
        )}
      </div>
      <input ref={inputRef} type="file" accept="image/*" capture="environment" multiple className="hidden" onChange={(e) => addFiles(e.target.files)} />
      {error && <p className="text-sm text-rose-600 font-semibold mt-2"><AlertTriangle size={16} className="inline" /> {error}</p>}
    </div>
  );
}
