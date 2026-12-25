export function excludedObjects(prompt: string): Set<string>;
export function namedObjects(prompt: string): string[];
export function parsePrompt(prompt: string, catalog?: ReadonlySet<string>): {
  included: string[];
  excluded: Set<string>;
  background: Set<string>;
  topic: string;
  only: boolean;
};
