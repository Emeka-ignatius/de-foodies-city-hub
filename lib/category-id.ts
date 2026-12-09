/** The anchor id of a menu category section ("Rice & Chicken" → "cat-rice-chicken"). Plain function: server or browser. */
export const categoryId = (name: string) => `cat-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
