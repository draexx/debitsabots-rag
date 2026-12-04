import type { SourceReference } from "@debitsabots/shared";

export function describeSource(source: SourceReference): string {
  return `${source.title} (${source.url})`;
}

console.log("De Bits a Bots ingestion pipeline scaffold");
