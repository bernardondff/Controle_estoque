import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function EstadoVazio({ icone: Icone, titulo, children }: { icone: LucideIcon; titulo: string; children?: ReactNode }) {
  return (
    <div className="vazio" role="status">
      <Icone className="icone" size={32} aria-hidden />
      <h2>{titulo}</h2>
      {children && <p>{children}</p>}
    </div>
  );
}
