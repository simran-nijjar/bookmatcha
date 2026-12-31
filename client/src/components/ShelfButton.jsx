import { useLayoutEffect, useRef, useState } from 'react';
import { BookIcon, BookmarkIcon, ChevronIcon, DoneIcon, RemoveIcon, StopIcon, TickIcon } from './Icons';
import { FormMessage } from './FormMessage';
import { useDropdown } from './useDropdown';

const SHELF_ICONS = { want_to_read: BookmarkIcon, reading: BookIcon, read: DoneIcon, dnf: StopIcon };
const MENU_ORDER = ['want_to_read', 'reading', 'read', 'dnf'];

const getPosition = ({ slug }) => (MENU_ORDER.includes(slug) ? MENU_ORDER.indexOf(slug) : MENU_ORDER.length);

export const ShelfButton = ({ shelves, shelfSlug, onChange, onRemove }) => {
    const { isOpen, toggle, close, handleBlur, container, button } = useDropdown();
    const [error, setError] = useState('');
    const shouldFocus = useRef(false);
    const options = [...shelves].sort((a, b) => getPosition(a) - getPosition(b));
    const current = shelves.find(({ slug }) => slug === shelfSlug);
    const CurrentIcon = SHELF_ICONS[shelfSlug] ?? BookmarkIcon;

    useLayoutEffect(() => {
        if (!shouldFocus.current) return;
        shouldFocus.current = false;
        button.current?.focus();
    });

    const choose = async (save) => {
        close();
        setError('');
        shouldFocus.current = true;
        const { error: saveError } = await save();
        if (saveError) {
            const { activeElement } = document;
            shouldFocus.current = activeElement === document.body || Boolean(container.current?.contains(activeElement));
            setError(saveError);
        }
    };

    const chooseShelf = (slug) => choose(() => (slug === shelfSlug ? {} : onChange(slug)));

    const menuButton = { ref: button, type: 'button', 'aria-expanded': isOpen, 'aria-controls': 'shelf-menu', onClick: toggle };

    return (
        <div>
            <div ref={container} className="shelf-button" onBlur={handleBlur}>
                {current ? (
                    <button {...menuButton} className="shelf-current" aria-label={`Shelf: ${current.name}`}>
                        <CurrentIcon />
                        <span className="shelf-name">{current.name}</span>
                        <ChevronIcon />
                    </button>
                ) : (
                    <div className="shelf-split">
                        <button type="button" className="shelf-add" onClick={() => chooseShelf('want_to_read')}>
                            <BookmarkIcon />
                            Want to read
                        </button>
                        <button {...menuButton} className="shelf-more" aria-label="Choose another shelf"><ChevronIcon /></button>
                    </div>
                )}
                <div id="shelf-menu" className="shelf-menu" hidden={!isOpen}>
                    <ul>
                        {options.map(({ slug, name }) => {
                            const Icon = SHELF_ICONS[slug] ?? BookmarkIcon;
                            return (
                                <li key={slug}>
                                    <button type="button" aria-pressed={slug === shelfSlug} onClick={() => chooseShelf(slug)}>
                                        <Icon />
                                        <span className="shelf-name">{name}</span>
                                        {slug === shelfSlug && <TickIcon />}
                                    </button>
                                </li>
                            );
                        })}
                        {current && (
                            <li className="shelf-remove">
                                <button type="button" onClick={() => choose(onRemove)}>
                                    <RemoveIcon />
                                    Remove from shelf
                                </button>
                            </li>
                        )}
                    </ul>
                </div>
            </div>
            <FormMessage error={error} />
        </div>
    );
};
