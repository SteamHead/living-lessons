/** Sheets of paper in a printables/ file: one `<div class="pg">` each, comments ignored. */
export const countSheets = (html: string) =>
	(html.replace(/<!--[\s\S]*?-->/g, '').match(/<div class="pg[ "]/g) ?? []).length;
