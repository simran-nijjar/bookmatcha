import { useRef, useState } from 'react';

export const useBusy = () => {
    const [busy, setBusy] = useState(null);
    const isRunning = useRef(false);

    const run = async (name, action, event) => {
        event?.preventDefault();
        if (isRunning.current) return;

        isRunning.current = true;
        setBusy(name);
        try {
            await action(event);
        } finally {
            isRunning.current = false;
            setBusy(null);
        }
    };

    return { busy, run };
};
