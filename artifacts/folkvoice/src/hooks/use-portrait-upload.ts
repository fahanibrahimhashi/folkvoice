import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getGetStorytellerQueryKey, useRequestPortraitUpload, useSaveStoryteller } from '@workspace/api-client-react';

const TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
type ImgType = (typeof TYPES)[number];
export const MAX_PORTRAIT_BYTES = 8 * 1024 * 1024;
const MIN_SIDE = 256;

export type UploadStage = 'idle' | 'checking' | 'requesting' | 'uploading' | 'saving' | 'done' | 'error';

function dims(file: File): Promise<{ w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { resolve({ w: img.naturalWidth, h: img.naturalHeight }); URL.revokeObjectURL(url); };
    img.onerror = () => { reject(new Error('unreadable')); URL.revokeObjectURL(url); };
    img.src = url;
  });
}

function putWithProgress(url: string, file: File, type: string, onProgress: (p: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Type', type);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`upload ${xhr.status}`)));
    xhr.onerror = () => reject(new Error('network'));
    xhr.send(file);
  });
}

export function usePortraitUpload() {
  const qc = useQueryClient();
  const request = useRequestPortraitUpload();
  const save = useSaveStoryteller();
  const [stage, setStage] = useState<UploadStage>('idle');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const requestAsync = request.mutateAsync;
  const saveAsync = save.mutateAsync;

  const upload = useCallback(async (file: File) => {
    setError(null);
    setProgress(0);
    if (!TYPES.includes(file.type as ImgType)) { setStage('error'); setError('Please choose a JPEG, PNG or WebP image.'); return false; }
    if (file.size > MAX_PORTRAIT_BYTES) { setStage('error'); setError('That image is over 8 MB. Try a smaller copy.'); return false; }
    setStage('checking');
    try {
      const { w, h } = await dims(file);
      if (w < MIN_SIDE || h < MIN_SIDE) { setStage('error'); setError(`That image is ${w}x${h}. It needs to be at least 256x256 pixels.`); return false; }
    } catch { setStage('error'); setError('We could not read that image. Try another file.'); return false; }
    try {
      setStage('requesting');
      const { uploadUrl, uploadId } = await requestAsync({ data: { contentType: file.type as ImgType, size: file.size } });
      setStage('uploading');
      await putWithProgress(uploadUrl, file, file.type, setProgress);
      setStage('saving');
      const st = await saveAsync({ data: { uploadId } });
      qc.setQueryData(getGetStorytellerQueryKey(), st);
      await qc.invalidateQueries({ queryKey: getGetStorytellerQueryKey() });
      setStage('done');
      return true;
    } catch (e) {
      const o = e as { data?: { error?: unknown }; status?: number } | null;
      setStage('error');
      setError(o?.data && typeof o.data.error === 'string' ? o.data.error
        : o?.status === 403 ? 'Only the storyteller owner can change this photo.'
        : 'The photo could not be uploaded. The current storyteller is unchanged; try again.');
      return false;
    }
  }, [qc, requestAsync, saveAsync]);

  const busy = stage === 'checking' || stage === 'requesting' || stage === 'uploading' || stage === 'saving';
  return { upload, stage, progress, error, busy };
}
