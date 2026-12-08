import { useEffect, useRef, type ReactNode } from "react";

/** Diálogo modal nativo (<dialog>): Esc e toque fora fecham. */
export function Modal({ titulo, aoFechar, children }: { titulo: string; aoFechar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} className="modal" aria-labelledby="modal-titulo" onClose={aoFechar}
      onClick={(e) => e.target === ref.current && ref.current?.close()}>
      <div className="modal-corpo">
        <h2 id="modal-titulo">{titulo}</h2>
        {children}
      </div>
    </dialog>
  );
}
