export interface SteamNode { tag: string; text?: string; href?: string; children: SteamNode[] }
export function parseSteamText(text: string): SteamNode[] {
  const root: SteamNode = { tag: 'root', children: [] }, stack = [root];
  const pattern = /\[(\/?)(h1|h2|h3|b|u|i|strike|spoiler|noparse|hr|url)(?:=([^\]]+))?\]/gi;
  let end = 0, match: RegExpExecArray | null;
  const literal = (value: string) => { if(value) stack.at(-1)!.children.push({tag:'text',text:value,children:[]}); };
  while ((match = pattern.exec(text))) {
    literal(text.slice(end, match.index)); end = pattern.lastIndex;
    const close = match[1], tag = match[2].toLowerCase(), href = match[3];
    if (close) { if (tag === 'hr') continue; if(stack.length > 1 && stack.at(-1)!.tag === tag) stack.pop(); else literal(match[0]); continue; }
    if (tag === 'noparse') {
      const stop = text.toLowerCase().indexOf('[/noparse]', end);
      if(stop >= 0) { literal(text.slice(end,stop)); end = stop+10; pattern.lastIndex=end; continue; }
      literal(match[0]); continue;
    }
    const node: SteamNode = { tag, href, children: [] }; stack.at(-1)!.children.push(node);
    if(tag !== 'hr') stack.push(node);
  }
  literal(text.slice(end)); return root.children;
}
