import { useState } from 'react';
import { CheckIcon, EyeIcon } from './Icons';
import { Field } from './Field';
import { PASSWORD_RULES } from '../utils/passwords';

export const PasswordFields = ({ fields, checklist, children }) => {
    const [isVisible, setIsVisible] = useState(false);

    return (
        <div className="password-fields">
            {fields.map((field) => <Field key={field.id} type={isVisible ? 'text' : 'password'} autoCapitalize="none" spellCheck={false} {...field} />)}
            <div className="password-options">
                <button type="button" className="text-button" onClick={() => setIsVisible(!isVisible)}>
                    <EyeIcon />
                    {isVisible ? 'Hide password' : 'Show password'}
                </button>
                {children}
            </div>
            {checklist && (
                <ul className="checklist" aria-label="Password requirements">
                    {PASSWORD_RULES.map((rule) => {
                        const isMet = rule.test(checklist.password, checklist.confirmation);
                        return (
                            <li key={rule.text} className={isMet ? 'is-met' : ''}>
                                <CheckIcon />
                                <span>{rule.text}{isMet && <span className="visually-hidden"> (done)</span>}</span>
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
};
