import { useCallback, useEffect, useState } from 'react';

const CONFIRM_MS = 1500;

export type Confirmation = {
  // True for a moment after confirm(), while the control shows that its action worked.
  confirmed: boolean;
  confirm: () => void;
};

// Confirms an action in place of a success toast. Confirming again restarts the moment.
export function useConfirmation(): Confirmation {
  const [confirmedAt, setConfirmedAt] = useState<number | null>(null);

  useEffect(() => {
    if (confirmedAt === null) return;
    const timer = setTimeout(() => setConfirmedAt(null), CONFIRM_MS);
    return () => clearTimeout(timer);
  }, [confirmedAt]);

  const confirm = useCallback(() => setConfirmedAt(Date.now()), []);
  return { confirmed: confirmedAt !== null, confirm };
}
