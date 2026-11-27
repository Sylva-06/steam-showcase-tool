import type { PlayerFields } from './player.js';
export interface MusicRequest {template:string;destination:'guide'|'profile';nonce:number}
export const defaultPlayer:PlayerFields={song:'Evening Sketch',artist:'Studio Session',lyrics:'今天的播放列表\n留一点时间给自己',position:'0:42',duration:'3:18',font:'normal',alignment:'center',url:'',playing:'pause',barLength:24,template:'taiji',customContent:'[b]欢迎来到我的小小收藏夹。[/b]\n游戏、音乐，和生活里的片刻。',destination:'guide'};
