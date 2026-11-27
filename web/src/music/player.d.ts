export interface PlayerFields {
  song: string; artist: string; lyrics: string; position: string; duration: string;
  font: string; alignment: string; url: string; playing: string; barLength: number;
  template: string; customContent: string; destination: 'guide' | 'profile';
}
export const templates: { id: string; name: string; description: string }[];
export function parseTime(value: string): number;
export function fancy(text: string, style: string): string;
export function validate(fields: PlayerFields): string[];
export function buildPlayer(fields: PlayerFields, listenLabel?: string): { title: string; description: string; preview: string; previewText: string; rows: {text:string;markup:string;width:number}[]; ratio: number };
