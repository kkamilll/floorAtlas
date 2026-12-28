import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { Modal } from './Modal';

interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
}

interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'error';
}

interface Feedback {
  /** Krótki komunikat, który sam znika. */
  toast: (text: string, kind?: Toast['kind']) => void;
  /** Pyta o potwierdzenie; zwraca `true` po zgodzie. */
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const FeedbackContext = createContext<Feedback | null>(null);

export function useFeedback(): Feedback {
  const value = useContext(FeedbackContext);
  if (!value) throw new Error('useFeedback wymaga FeedbackProvider');
  return value;
}

let nextToastId = 1;

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [question, setQuestion] = useState<(ConfirmOptions & { resolve: (ok: boolean) => void }) | null>(
    null
  );

  const toast = useCallback<Feedback['toast']>((text, kind = 'info') => {
    const id = nextToastId++;
    setToasts((list) => [...list, { id, text, kind }]);
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), kind === 'error' ? 7000 : 3500);
  }, []);

  const confirm = useCallback<Feedback['confirm']>(
    (options) => new Promise((resolve) => setQuestion({ ...options, resolve })),
    []
  );

  const answer = (ok: boolean) => {
    question?.resolve(ok);
    setQuestion(null);
  };

  const value = useMemo(() => ({ toast, confirm }), [toast, confirm]);
  return (
    <FeedbackContext.Provider value={value}>
      {children}
      {question && (
        <Modal title={question.title} size="small" onClose={() => answer(false)}>
          <div className="modal-body">
            <p className="modal-message">{question.message}</p>
            <div className="modal-actions">
              <button type="button" className="btn" onClick={() => answer(false)}>
                Anuluj
              </button>
              <button
                type="button"
                className={`btn ${question.danger ? 'btn-danger' : 'btn-primary'}`}
                onClick={() => answer(true)}
                autoFocus
              >
                {question.confirmLabel}
              </button>
            </div>
          </div>
        </Modal>
      )}
      <div className="toasts" role="status">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.kind}`}>
            {t.text}
          </div>
        ))}
      </div>
    </FeedbackContext.Provider>
  );
}
