import { queryOptions } from "@tanstack/react-query";

export interface RecipeSummary {
	title: string;
	slug: string;
	section: string;
	keywords: string[];
	subtitle_or_note: string | null;
}

export interface SectionTitle {
	title: string;
	slug: string;
	section: number;
}

export type RecipeSlugIndex = Record<string, RecipeSummary>;
export type RecipeSearchIndex = Record<string, string[]>;
export type SectionIndex = Record<string, SectionTitle>;

async function fetchJson<T>(path: string): Promise<T> {
	const response = await fetch(path);
	if (!response.ok) {
		throw new Error(`Could not load cookbook data (${response.status}).`);
	}
	return response.json() as Promise<T>;
}

async function fetchMarkdown(path: string): Promise<string> {
	const response = await fetch(path);
	if (!response.ok) {
		throw new Error(`Could not load cookbook text (${response.status}).`);
	}
	return response.text();
}

export const sectionIndexQuery = queryOptions({
	queryKey: ["cookbook", "sections"],
	queryFn: () => fetchJson<SectionIndex>("/data/section_index.json"),
});

export const recipeSlugIndexQuery = queryOptions({
	queryKey: ["cookbook", "recipe-index"],
	queryFn: () => fetchJson<RecipeSlugIndex>("/data/recipe_slug_index.json"),
});

export const recipeSearchIndexQuery = queryOptions({
	queryKey: ["cookbook", "search-index"],
	queryFn: () => fetchJson<RecipeSearchIndex>("/data/recipe_search_index.json"),
});

export const introductionQuery = queryOptions({
	queryKey: ["cookbook", "introduction"],
	queryFn: () => fetchMarkdown("/data/introduction.md"),
});

export const acknowledgementsQuery = queryOptions({
	queryKey: ["cookbook", "acknowledgements"],
	queryFn: () => fetchMarkdown("/data/acknowledgements.md"),
});

export const recipeTextQuery = (slug: string) =>
	queryOptions({
		queryKey: ["cookbook", "recipe-text", slug],
		queryFn: () =>
			fetchMarkdown(`/data/recipes/${encodeURIComponent(slug)}.md`),
	});
