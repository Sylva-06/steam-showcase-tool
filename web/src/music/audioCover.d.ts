export interface AudioTags {pics:{type:number;data:Uint8Array}[];title:string;artist:string}
export function readTags(file:Blob):Promise<AudioTags|null>;
export function extractCover(file:Blob):Promise<{blob:Blob;title:string;artist:string}>;
