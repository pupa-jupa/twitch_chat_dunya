import { useEffect } from 'react';
import type { OverlayConfig } from '../types/chat';

const remoteFonts = [
  { family: 'Inter', weights: [300, 400, 500, 600, 700, 800] },
  { family: 'Roboto', weights: [300, 400, 500, 700] },
  { family: 'Open Sans', weights: [300, 400, 500, 600, 700] },
  { family: 'Nunito', weights: [300, 400, 500, 600, 700, 800] },
  { family: 'Poppins', weights: [300, 400, 500, 600, 700] },
  { family: 'Exo 2', weights: [300, 400, 500, 600, 700, 800] },
  { family: 'Orbitron', weights: [400, 500, 600, 700, 800] },
  { family: 'Press Start 2P', weights: [400] },
];

function decodeFamily(family: string): string {
  return family.trim().replace(/^(['"])([\s\S]*)\1$/u, '$2')
    .replace(/\\([0-9a-f]{1,6})(?:\r\n|[\t\n\f\r ])?|\\(?:\r\n|[\n\r\f])|\\([^\n\r\f])/giu,
      (_escape, hex: string | undefined, literal: string | undefined) => {
        if (hex === undefined) return literal ?? '';
        const code = Number.parseInt(hex, 16);
        return code === 0 || code > 0x10FFFF || (code >= 0xD800 && code <= 0xDFFF) ? '\uFFFD' : String.fromCodePoint(code);
      },
    )
    .replace(/\s+/gu, ' ').toLowerCase();
}

export function useChatFonts({ fontFamily }: OverlayConfig, editor = false): void {
  useEffect(() => {
    const selected = new Set(
      (fontFamily.match(/(?:\\[\s\S]|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|[^,'"\\])+/gu) ?? []).map(decodeFamily),
    );
    if (editor) selected.add('inter');
    const fonts = remoteFonts.filter(({ family }) => selected.has(family.toLowerCase()));
    if (fonts.length === 0) return;

    const requestFonts = () => {
      const pendingOrLoaded = new Set(
        [...document.querySelectorAll<HTMLLinkElement>('link[data-chat-font]')].map(link => link.dataset.chatFont),
      );
      for (const { family, weights } of fonts) {
        if (pendingOrLoaded.has(family)) continue;
        const url = new URL('https://fonts.googleapis.com/css2');
        url.searchParams.set('family', `${family}:wght@${weights.join(';')}`);
        url.searchParams.set('display', 'swap');
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = url.href;
        link.dataset.chatFont = family;
        link.addEventListener('error', () => link.remove(), { once: true });
        document.head.append(link);
      }
    };

    requestFonts();
    window.addEventListener('online', requestFonts);
    return () => window.removeEventListener('online', requestFonts);
  }, [fontFamily, editor]);
}
