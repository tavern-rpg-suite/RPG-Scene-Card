import { getContext } from '../../../../extensions.js';
import { state } from '../core/state.js';
import en from './en.js';
import ru from './ru.js';

export const I18N = { en, ru };

export function t(key) {
    const lang = state.settings?.language;
    return (I18N[lang] || I18N.en)[key] || I18N.en[key] || key;
}

export function tr(key) {
    return t(key).replace(/\{user\}/g, getContext().name1 || 'User');
}
