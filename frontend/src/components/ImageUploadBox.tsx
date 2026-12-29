import React, { useRef } from 'react';
import { Button } from './ui/Button';
import { resolveUploadUrl } from '../utils/format';

export interface ImageUploadBoxProps {
  buttonLabel?: string;
  helperText?: string;
  selectedFile: File | null;
  existingImageUrl?: string | null;
  onSelectFile: (file: File | null) => void;
  onRemoveExisting?: () => void;
}

export const ImageUploadBox: React.FC<ImageUploadBoxProps> = ({
  buttonLabel = 'Unggah Foto',
  helperText = 'Opsional · JPG atau PNG (maks. 5 MB)',
  selectedFile,
  existingImageUrl,
  onSelectFile,
  onRemoveExisting,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const previewUrl = selectedFile
    ? URL.createObjectURL(selectedFile)
    : resolveUploadUrl(existingImageUrl);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    onSelectFile(file);
  };

  const handleClear = () => {
    if (inputRef.current) {
      inputRef.current.value = '';
    }
    if (selectedFile) {
      onSelectFile(null);
    } else if (onRemoveExisting) {
      onRemoveExisting();
    }
  };

  return (
    <div className="border-1.5 border-line rounded-[8px] p-3.5 bg-surface flex items-center justify-between gap-4">
      <div className="flex items-center gap-3.5 min-w-0">
        <input
          ref={inputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          onChange={handleFileChange}
          className="hidden"
        />
        <Button
          type="button"
          variant="outline"
          onClick={() => inputRef.current?.click()}
        >
          {buttonLabel}
        </Button>

        {previewUrl && (
          <img
            src={previewUrl}
            alt="Pratinjau unggahan"
            className="w-12 h-12 rounded-[8px] object-cover border-1.5 border-line shrink-0"
          />
        )}

        <div className="min-w-0">
          <div className="text-[16px] font-medium text-ink truncate">
            {selectedFile
              ? selectedFile.name
              : existingImageUrl
                ? 'Foto tersimpan'
                : helperText}
          </div>
          {(selectedFile || existingImageUrl) && (
            <div className="text-[16px] text-ink-muted">{helperText}</div>
          )}
        </div>
      </div>

      {(selectedFile || existingImageUrl) && (
        <Button type="button" variant="outline-danger" onClick={handleClear}>
          Hapus Foto
        </Button>
      )}
    </div>
  );
};
