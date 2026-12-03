'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import {
  ConfirmDialog,
  type ConfirmOptions,
} from '@/components/shared/confirm-dialog';

interface Snapshot {
  open: boolean;
  options: ConfirmOptions;
}

/** One pending question per hook: its open state, the options it was asked with, and the promise to settle. */
const createConfirmStore = (initial: ConfirmOptions) => {
  let defaults = initial;
  let snapshot: Snapshot = { open: false, options: initial };
  let resolve: ((confirmed: boolean) => void) | null = null;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((listener) => listener());

  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => snapshot,
    setDefaults: (next: ConfirmOptions) => {
      defaults = next;
      if (!snapshot.open) snapshot = { open: false, options: next };
      emit();
    },
    ask: (overrides?: Partial<ConfirmOptions>) =>
      new Promise<boolean>((next) => {
        resolve?.(false); // a second question cancels the first
        resolve = next;
        snapshot = { open: true, options: { ...defaults, ...overrides } };
        emit();
      }),
    // Options stay in the snapshot after settling, so the closing animation keeps its text.
    settle: (confirmed: boolean) => {
      resolve?.(confirmed);
      resolve = null;
      snapshot = { ...snapshot, open: false };
      emit();
    },
  };
};

type ConfirmStore = ReturnType<typeof createConfirmStore>;

const ConfirmDialogHost = ({ store }: { store: ConfirmStore }) => {
  const { open, options } = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  );
  return (
    <ConfirmDialog
      {...options}
      open={open}
      onConfirm={() => store.settle(true)}
      onCancel={() => store.settle(false)}
    />
  );
};

/**
 * `const [ConfirmDialog, confirm] = useConfirm({ title, description, confirmLabel, cancelLabel, variant })`
 * Render `<ConfirmDialog />` once, then `if (await confirm()) mutate(…)`. `confirm()` resolves true on the action,
 * false on cancel, Escape, the backdrop or a swipe. `confirm({ title })` overrides options for one question
 * («Supprimer Café Bloom ?»). The returned component is stable: it never remounts, so open and close animate.
 */
export const useConfirm = (options: ConfirmOptions) => {
  const [store] = useState(() => createConfirmStore(options));
  const { title, description, confirmLabel, cancelLabel, variant } = options;

  useEffect(() => {
    store.setDefaults({
      title,
      description,
      confirmLabel,
      cancelLabel,
      variant,
    });
  }, [store, title, description, confirmLabel, cancelLabel, variant]);

  // Settle a pending promise if the caller unmounts with the dialog open.
  useEffect(() => () => store.settle(false), [store]);

  const [BoundConfirmDialog] = useState(() => {
    const Bound = () => <ConfirmDialogHost store={store} />;
    Bound.displayName = 'ConfirmDialog';
    return Bound;
  });

  const confirm = useCallback(
    (overrides?: Partial<ConfirmOptions>) => store.ask(overrides),
    [store],
  );

  return [BoundConfirmDialog, confirm] as const;
};
