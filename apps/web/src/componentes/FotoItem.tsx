import { useState } from "react";
import { ImageOff } from "lucide-react";

export function FotoItem({ src, className }: { src: string | null; className?: string }) {
  const [falhou, setFalhou] = useState(false);
  if (!src || falhou) {
    return (
      <span className={`foto-ausente ${className ?? ""}`} role="img" aria-label="Item sem foto">
        <ImageOff size={24} aria-hidden />
      </span>
    );
  }
  return <img className={className} src={src} alt="" loading="lazy" decoding="async" onError={() => setFalhou(true)} />;
}
