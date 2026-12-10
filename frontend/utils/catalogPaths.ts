/**
 * Public URLs of the class / entrance-exam catalog pages. Build every link through these so a URL
 * change is made in one place.
 *
 * Classes live at /classes and /classes/{slug} (e.g. /classes/class-10). The pages themselves are
 * still the app/tests/[category] route: next.config.ts rewrites /classes… to /tests/class… and
 * permanently redirects the old /tests/class… URLs to the new ones.
 * Entrance exams stay at /tests/entrance and /tests/entrance/{slug}.
 */
export type CatalogCategory = "class" | "entrance";

export const CLASSES_PATH = "/classes";
export const ENTRANCE_PATH = "/tests/entrance";

/** The list page of a category: /classes or /tests/entrance. */
export function catalogListPath(category: CatalogCategory): string {
  return category === "class" ? CLASSES_PATH : ENTRANCE_PATH;
}

/** One class or exam page: /classes/class-10 or /tests/entrance/neet. */
export function catalogItemPath(category: CatalogCategory, slug: string): string {
  return `${catalogListPath(category)}/${slug}`;
}
