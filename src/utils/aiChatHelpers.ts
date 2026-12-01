import type { SupportedLanguage } from './i18n';

export const VALID_AI_LANGUAGES: SupportedLanguage[] = ['en', 'te', 'hi', 'ta', 'kn'];

export interface KeyEventLike {
  key: string;
  shiftKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  isComposing?: boolean;
  keyCode?: number;
}

/**
 * Determines whether a keydown event in the AI chat textarea should submit the message.
 * - Enter: send
 * - Ctrl+Enter / Cmd+Enter: send
 * - Shift+Enter: insert newline (do NOT send)
 * - IME composition (isComposing / keyCode 229): do NOT send
 * - Empty/whitespace-only or already loading: do NOT send
 */
export function shouldSendOnKeyDown(
  event: KeyEventLike,
  inputValue: string,
  isBusy: boolean,
): boolean {
  if (event.key !== 'Enter') return false;
  if (event.isComposing || event.keyCode === 229) return false;
  if (event.shiftKey) return false;
  if (event.altKey) return false;

  // Allow Enter or Ctrl+Enter or Cmd+Enter
  const isPlainEnter = !event.ctrlKey && !event.metaKey;
  const isModifierEnter = Boolean(event.ctrlKey || event.metaKey);
  if (!isPlainEnter && !isModifierEnter) return false;

  if (isBusy) return false;
  if (!inputValue || !inputValue.trim()) return false;

  return true;
}

/**
 * Validates and normalizes a language code to one of the 5 supported AI languages.
 */
export function normalizeAiLanguage(lang?: string | null): SupportedLanguage {
  if (lang && VALID_AI_LANGUAGES.includes(lang as SupportedLanguage)) {
    return lang as SupportedLanguage;
  }
  return 'en';
}
