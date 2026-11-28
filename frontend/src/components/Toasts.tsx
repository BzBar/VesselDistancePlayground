import { X } from "lucide-react";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";

type Kind = "info" | "success" | "warning" | "error";
interface Toast {
  id: number;
  kind: Kind;
  message: string;
}

const ACCENT: Record<Kind, string> = {
  info: "border-l-action",
  success: "border-l-ok",
  warning: "border-l-warn",
  error: "border-l-alert",
};

const ToastContext = createContext<(kind: Kind, message: string) => void>(() => {});

export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const push = useCallback(
    (kind: Kind, message: string) => {
      const id = ++nextId.current;
      // The same message is shown once, not stacked.
      setToasts((list) => [...list.filter((t) => t.message !== message), { id, kind, message }]);
      if (kind !== "error") setTimeout(() => dismiss(id), 5000);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed top-28 left-1/2 z-[2000] flex w-80 -translate-x-1/2 flex-col gap-2">
        {toasts.map((toast) => (
          <div key={toast.id} className={`glass pointer-events-auto flex items-start gap-2 border-l-4! p-3 text-sm text-navy ${ACCENT[toast.kind]}`}>
            <span className="flex-1">{toast.message}</span>
            <button aria-label="Dismiss notification" onClick={() => dismiss(toast.id)}>
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
