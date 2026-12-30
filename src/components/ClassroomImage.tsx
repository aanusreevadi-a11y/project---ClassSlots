import { useState } from 'react';
import { Building2 } from 'lucide-react';

interface ClassroomImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function ClassroomImage({ src, alt, className = '', fallbackLabel }: ClassroomImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 via-slate-50 to-blue-50 text-slate-400 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Building2 className="w-8 h-8 mb-2 stroke-[1.5]" />
        {fallbackLabel && (
          <span className="text-xs font-medium text-slate-500 px-3 text-center">{fallbackLabel}</span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
