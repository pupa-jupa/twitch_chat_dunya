import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync(new URL('../components/ConfiguratorV2.tsx', import.meta.url), 'utf8');

describe('configurator high-frequency controls', () => {
  it('coalesces range changes during input and flushes the final value', () => {
    const rangeSource = source.slice(
      source.indexOf('function InputRange'),
      source.indexOf('function InputColor'),
    );

    expect(rangeSource).toContain('useFrameCoalescer');
    expect(rangeSource).toMatch(/onChange=\{event => \{[\s\S]*schedule\(next\)/u);
    expect(rangeSource).toMatch(/const flushValue[\s\S]*schedule\(next\)[\s\S]*flush\(\)/u);
    expect(rangeSource).toMatch(/onPointerUp=\{event => flushValue/u);
    expect(rangeSource).toMatch(/onBlur=\{event => flushValue/u);
    expect(rangeSource).not.toMatch(/onPointerUp=\{event => commit/u);
  });

  it('streams valid native and text colors without native event listeners', () => {
    const colorSource = source.slice(
      source.indexOf('function InputColor'),
      source.indexOf('function Select'),
    );

    expect(colorSource).toContain('useFrameCoalescer');
    expect(colorSource).toMatch(/onInput=\{event =>[\s\S]*schedule/u);
    expect(colorSource).toMatch(/isValidHexColor\(next\)[\s\S]*schedule\(next\)/u);
    expect(colorSource).toContain('flush();');
    expect(colorSource).not.toContain("addEventListener('change'");
  });

  it('uses an animation-speed step that represents the Kiku 320 ms default exactly', () => {
    expect(source).toContain(
      "InputRange value={config.animationSpeed} onChange={value => update('animationSpeed', value)} min={100} max={1000} step={20} unit=\"мс\"",
    );
  });

  it('hides generic preview dimension sliders when Kiku owns the canvas size', () => {
    const layoutSource = source.slice(
      source.indexOf("{has('layout')"),
      source.indexOf("{has('chat-frame')"),
    );

    expect(layoutSource).toMatch(/\{!isKiku && \(\s*<>[\s\S]*Preview width[\s\S]*Preview height[\s\S]*<\/>\s*\)\}/u);
  });
});
