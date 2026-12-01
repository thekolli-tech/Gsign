import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeAiLanguage, shouldSendOnKeyDown } from './aiChatHelpers.ts';

describe('AI Chat Keyboard & Language Helpers', () => {
  it('sends on plain Enter when message is non-empty and not busy', () => {
    assert.equal(shouldSendOnKeyDown({ key: 'Enter' }, 'Hello AI', false), true);
  });

  it('inserts newline on Shift+Enter without sending', () => {
    assert.equal(
      shouldSendOnKeyDown({ key: 'Enter', shiftKey: true }, 'Line 1', false),
      false,
    );
  });

  it('sends on Ctrl+Enter and Cmd+Enter', () => {
    assert.equal(
      shouldSendOnKeyDown({ key: 'Enter', ctrlKey: true }, 'Line 1\nLine 2', false),
      true,
    );
    assert.equal(
      shouldSendOnKeyDown({ key: 'Enter', metaKey: true }, 'Line 1\nLine 2', false),
      true,
    );
  });

  it('rejects empty or whitespace-only messages', () => {
    assert.equal(shouldSendOnKeyDown({ key: 'Enter' }, '', false), false);
    assert.equal(shouldSendOnKeyDown({ key: 'Enter' }, '   \n\t  ', false), false);
  });

  it('prevents duplicate submissions while busy or during IME composition', () => {
    assert.equal(shouldSendOnKeyDown({ key: 'Enter' }, 'Hello', true), false);
    assert.equal(
      shouldSendOnKeyDown({ key: 'Enter', isComposing: true }, 'Hello', false),
      false,
    );
    assert.equal(
      shouldSendOnKeyDown({ key: 'Enter', keyCode: 229 }, 'Hello', false),
      false,
    );
  });

  it('normalizes supported languages and falls back safely for unsupported values', () => {
    assert.equal(normalizeAiLanguage('te'), 'te');
    assert.equal(normalizeAiLanguage('hi'), 'hi');
    assert.equal(normalizeAiLanguage('ta'), 'ta');
    assert.equal(normalizeAiLanguage('kn'), 'kn');
    assert.equal(normalizeAiLanguage('en'), 'en');
    assert.equal(normalizeAiLanguage('fr'), 'en');
    assert.equal(normalizeAiLanguage(undefined), 'en');
  });
});
