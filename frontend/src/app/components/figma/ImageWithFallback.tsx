import { useState } from 'react';
import { ImageOff } from 'lucide-react';

interface ImageWithFallbackProps {
  src: string;
  alt: string;
  className?: string;
}

/**
 * Renders <img src>, falling back to a neutral placeholder if the image
 * fails to load (missing file, broken /static path, etc.) instead of
 * showing a browser's broken-image icon.
 *
 * Not part of the files you uploaded — referenced by ProductCatalog but
 * never provided, so this is a reasonable reconstruction. Swap in your
 * real one if it does more (e.g. blur-up placeholders, Unsplash params).
 */
export function ImageWithFallback({ src, alt, className }: ImageWithFallbackProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div className={`flex items-center justify-center bg-accent/30 ${className ?? ''}`}>
        <ImageOff className="w-6 h-6 text-muted-foreground/40" />
      </div>
    );
  }

  return <img src={src} alt={alt} className={className} onError={() => setFailed(true)} />;
}
