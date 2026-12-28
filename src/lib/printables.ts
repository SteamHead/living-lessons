/* The handouts in printables/, keyed by lesson id. */
import { countSheets } from './sheets';
export { countSheets };
const files = import.meta.glob<string>('../../printables/*.html', { eager: true, query: '?raw', import: 'default' });

export const printables: Record<string, string> = Object.fromEntries(
	Object.entries(files).map(([path, html]) => [path.split('/').pop()!.replace('.html', ''), html]),
);
