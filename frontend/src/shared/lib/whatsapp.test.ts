import { describe, expect, it } from 'vitest';
import { whatsAppLink, whatsAppNumber } from './whatsapp';

describe('whatsAppNumber', () => {
  it.each([
    ['11 5555-1234', '5491155551234'],
    ['011 15 5555-1234', '5491155551234'],
    ['11 15 5555 1234', '5491155551234'],
    ['+54 9 11 5555 1234', '5491155551234'],
    ['+54 11 5555 1234', '5491155551234'],
    ['0351 15 555-1234', '5493515551234'],
    ['+1 (415) 555-0100', '14155550100'],
  ])('%s → %s', (phone, expected) => {
    expect(whatsAppNumber(phone)).toBe(expected);
  });

  it('rejects what cannot be a phone', () => {
    expect(whatsAppNumber('123')).toBeNull();
    expect(whatsAppNumber('')).toBeNull();
  });
});

describe('whatsAppLink', () => {
  it('opens the chat with that number and the text already written', () => {
    expect(whatsAppLink('11 5555-1234', '¡Hola! 10:00')).toBe(
      'https://wa.me/5491155551234?text=%C2%A1Hola!%2010%3A00',
    );
  });

  it('lets the person choose the chat when there is no valid phone', () => {
    expect(whatsAppLink(undefined, 'hola')).toBe('https://wa.me/?text=hola');
  });
});
