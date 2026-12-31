import { useEffect, useId, useRef } from 'react';

export const ConfirmDialog = ({ question, confirmLabel, onConfirm, onClose }) => {
    const dialog = useRef(null);
    const cancel = useRef(null);
    const questionId = useId();

    useEffect(() => {
        dialog.current.showModal();
        cancel.current.focus();
    }, []);

    const confirm = () => {
        dialog.current.close();
        onConfirm();
    };

    return (
        <dialog ref={dialog} className="confirm-dialog" aria-labelledby={questionId} onClose={onClose}>
            <p id={questionId}>{question}</p>
            <div className="confirm-buttons">
                <button type="button" className="button" onClick={confirm}>{confirmLabel}</button>
                <button ref={cancel} type="button" className="button button-secondary" onClick={() => dialog.current.close()}>Cancel</button>
            </div>
        </dialog>
    );
};
