/* Small helpers shared by the classroom screens. */

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const pageData = <T>() => JSON.parse($('data').textContent!) as T;

/** Builds an element. Text always goes in as text, never as markup. */
export function el<K extends keyof HTMLElementTagNameMap>(
	tag: K, props: Partial<HTMLElementTagNameMap[K]> & { class?: string } = {}, ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
	const node = document.createElement(tag);
	const { class: cls, ...rest } = props as any;
	if (cls) node.className = cls;
	Object.assign(node, rest);
	node.append(...children);
	return node;
}

/** Rubric and evidence lines are our own build-time HTML (escaped in lesson.ts). */
export function html(tag: 'p' | 'span', markup: string): HTMLElement {
	const node = document.createElement(tag);
	node.innerHTML = markup;
	return node;
}

// Which class is in the room, and the state of a lesson in progress. Kept per
// tab, so two tabs can hold two classes and closing the tab ends the lesson.
const tab = {
	get: (k: string) => { try { return sessionStorage.getItem(k); } catch { return null; } },
	set: (k: string, v: string) => { try { sessionStorage.setItem(k, v); } catch { /* lesson still runs */ } },
	del: (k: string) => { try { sessionStorage.removeItem(k); } catch { /* nothing to clear */ } },
};
export const currentClass = () => tab.get('ll.class');
export const setCurrentClass = (id: string | null) => id ? tab.set('ll.class', id) : tab.del('ll.class');
const lessonKey = (hexId: string) => `ll.lesson.${currentClass() ?? 'practice'}.${hexId}`;
export const lessonState = (hexId: string) => JSON.parse(tab.get(lessonKey(hexId)) ?? 'null');
export const keepLessonState = (hexId: string, state: unknown) => tab.set(lessonKey(hexId), JSON.stringify(state));
export const freshLesson = (hexId: string) => tab.del(lessonKey(hexId));
