/** References to Illustrator clip-path and mask definitions. */
export interface SvgReferences {
  clipIds?: readonly string[];
  maskIds?: readonly string[];
}

export interface TargetLayeredSvgOptions {
  baseHiddenSelectors: readonly string[];
  pawVisibleSelectors: readonly string[];
}

export function removeElementsByReferences(markup: string, references: SvgReferences): string;
export function selectElementsByReferences(markup: string, references: SvgReferences): string;
export function retainElementsByReferences(markup: string, references: SvgReferences): string;
export function findElementMarkupByAttribute(markup: string, attribute: string, value: string): string;
export function removeElementsByOpenTagFragments(markup: string, fragmentSets: readonly (readonly string[])[]): string;
export function createTargetLayeredSvg(source: string, options: TargetLayeredSvgOptions): string;
export function extractSvgDocument(source: string, visibleMarkup: string): string;
