import { useEffect, useRef, useState } from 'react';

export const useDropdown = () => {
    const [openedBy, setOpenedBy] = useState(null);
    const container = useRef(null);
    const button = useRef(null);
    const isOpen = openedBy !== null;

    useEffect(() => {
        if (!isOpen) return;

        const handleKeyDown = (event) => {
            if (event.key !== 'Escape') return;
            setOpenedBy(null);
            button.current?.focus();
        };
        const handlePointerDown = (event) => {
            if (!container.current?.contains(event.target)) setOpenedBy(null);
        };

        document.addEventListener('keydown', handleKeyDown);
        document.addEventListener('pointerdown', handlePointerDown);
        return () => {
            document.removeEventListener('keydown', handleKeyDown);
            document.removeEventListener('pointerdown', handlePointerDown);
        };
    }, [isOpen]);

    const handleBlur = ({ relatedTarget }) => {
        const hasLeft = relatedTarget ? !container.current.contains(relatedTarget) : !document.hasFocus();
        if (hasLeft) setOpenedBy(null);
    };

    const toggle = () => setOpenedBy((current) => (current === 'click' ? null : 'click'));
    const close = () => setOpenedBy(null);

    return { isOpen, setOpenedBy, toggle, close, handleBlur, container, button };
};
