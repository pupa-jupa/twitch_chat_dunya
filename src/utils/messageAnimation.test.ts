// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getMessageAnimationTimingFunction } from './messageAnimation';

describe('message motion preset timing', () => {
  it('keeps the default soft motion curve', () => {
    expect(getMessageAnimationTimingFunction('soft', false)).toBe('ease');
  });

  it('gives snap a quick deceleration without overshoot', () => {
    expect(getMessageAnimationTimingFunction('snap', false)).toBe('cubic-bezier(0.2,0,0,1)');
  });

  it('gives arcade a spring-like overshoot', () => {
    expect(getMessageAnimationTimingFunction('arcade', false)).toBe('cubic-bezier(0.34,1.56,0.64,1)');
  });

  it.each(['soft', 'snap', 'arcade'] as const)('overrides %s timing when reduced motion is enabled', preset => {
    expect(getMessageAnimationTimingFunction(preset, true)).toBe('linear');
  });
});

describe('hero event attention styles', () => {
  const css = readFileSync('src/index.css', 'utf8');

  function computedHeroStyle(active: boolean): { padding: string; boxShadow: string } {
    // Use the stylesheet's actual hero rules with a normal message baseline.
    const heroRules = [...css.matchAll(/[^{}]*\.event-card-hero[^{}]*\{[^{}]*\}/gu)].map(match => match[0]).join('\n');
    const sheet = document.createElement('style');
    sheet.textContent = `.message { padding: 10px; box-shadow: none; }${heroRules}`;
    const element = document.createElement('div');
    element.className = `message event-card-hero${active ? ' event-card-hero-active' : ''}`;
    document.head.append(sheet);
    document.body.append(element);
    try {
      const style = getComputedStyle(element);
      return { padding: style.padding, boxShadow: style.boxShadow };
    } finally {
      sheet.remove();
      element.remove();
    }
  }

  it('retains the normal message padding and shadow with hero events disabled', () => {
    expect(computedHeroStyle(false)).toEqual({ padding: '10px', boxShadow: 'none' });
  });

  it('enlarges and highlights a hero event only while its active class is present', () => {
    const style = computedHeroStyle(true);
    expect(style.padding).toBe('12px 14px');
    expect(style.boxShadow).toContain('0 0 24px');
  });
});
