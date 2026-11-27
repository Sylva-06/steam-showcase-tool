export interface ResourceGroup { title: string; intro: string; sites: [string, string, string][] }
export const categories: { id: string; name: string; children: [string,string][] }[];
export const resources: Record<string, ResourceGroup>;
