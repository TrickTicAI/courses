'use client';

import * as React from 'react';
import { Toast } from '@base-ui/react/toast';

/** One manager for the whole app, so `toast()` works from any event handler. */
const manager = Toast.createToastManager();

export type Tone = 'success' | 'error' | 'warning' | 'info';

export interface ToastOptions {
  description?: React.ReactNode;
  /** One action, such as "Undo". */
  action?: { label: string; onClick: () => void };
  /** Milliseconds; 0 keeps it until dismissed. */
  duration?: number;
}

function show(title: React.ReactNode, options: ToastOptions = {}, type?: Tone) {
  return manager.add({
    title,
    description: options.description,
    type,
    timeout: options.duration,
    priority: type === 'error' ? 'high' : 'low',
    actionProps: options.action ? { children: options.action.label, onClick: options.action.onClick } : undefined,
  });
}

/**
 * Say what an action just did. Use it for results, never for a lasting state
 * (that is an Alert inside the part it is about), and skip it when the change
 * is already in view.
 */
export const toast = Object.assign((title: React.ReactNode, options?: ToastOptions) => show(title, options), {
  success: (title: React.ReactNode, options?: ToastOptions) => show(title, options, 'success'),
  error: (title: React.ReactNode, options?: ToastOptions) => show(title, options, 'error'),
  warning: (title: React.ReactNode, options?: ToastOptions) => show(title, options, 'warning'),
  info: (title: React.ReactNode, options?: ToastOptions) => show(title, options, 'info'),
  dismiss: (id: string) => manager.close(id),
});

// The manager and live region stay mounted so the first notification is announced.
const ToastList = React.lazy(() => import('./toast-list'));

function ToastItems({ closeLabel }: { closeLabel: string }) {
  const { toasts } = Toast.useToastManager();
  return toasts.length ? (
    <React.Suspense fallback={null}>
      <ToastList closeLabel={closeLabel} />
    </React.Suspense>
  ) : null;
}

/**
 * Where toasts appear: bottom centre, above a phone's tab bar. Mounted once by
 * <UiProvider>. Built on Base UI's Toast, so it injects no styles at run time.
 */
export function Toaster({ closeLabel }: { closeLabel: string }) {
  return (
    <Toast.Provider toastManager={manager}>
      <Toast.Portal>
        <Toast.Viewport className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--tabbar-h)+0.75rem)] z-[60] mx-auto flex w-[min(26rem,calc(100%-2rem))] flex-col-reverse items-center gap-2 outline-none md:bottom-6">
          <ToastItems closeLabel={closeLabel} />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
}
