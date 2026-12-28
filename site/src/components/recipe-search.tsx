import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import Fuse from "fuse.js";
import { useMemo, useState } from "react";
import {
	type RecipeSummary,
	recipeSearchIndexQuery,
	recipeSlugIndexQuery,
} from "../lib/cookbook-data";

const FUZZY_THRESHOLD = 0.35;
const MIN_QUERY_LENGTH = 2;
const MAX_RESULTS = 8;

interface KeywordDocument {
	term: string;
	slugs: string[];
}

interface ScoredRecipe {
	recipe: RecipeSummary;
	score: number;
}

function findRecipes(
	query: string,
	keywords: KeywordDocument[],
	recipes: RecipeSummary[],
): ScoredRecipe[] {
	const keywordFuse = new Fuse(keywords, {
		keys: ["term"],
		includeScore: true,
		ignoreLocation: true,
		minMatchCharLength: MIN_QUERY_LENGTH,
		threshold: FUZZY_THRESHOLD,
	});
	const titleFuse = new Fuse(recipes, {
		keys: ["title"],
		includeScore: true,
		ignoreLocation: true,
		minMatchCharLength: MIN_QUERY_LENGTH,
		threshold: FUZZY_THRESHOLD,
	});

	const scores = new Map<string, number>();
	for (const match of keywordFuse.search(query)) {
		const similarity = 1 - (match.score ?? 1);
		for (const slug of match.item.slugs) {
			scores.set(slug, (scores.get(slug) ?? 0) + similarity);
		}
	}

	const titleSimilarities = new Map<string, number>();
	for (const match of titleFuse.search(query)) {
		titleSimilarities.set(match.item.slug, 1 - (match.score ?? 1));
	}

	return [...scores.entries()]
		.map(([slug, keywordScore]) => {
			const recipe = recipes.find((item) => item.slug === slug);
			return recipe
				? {
						recipe,
						score: keywordScore + 1.5 * (titleSimilarities.get(slug) ?? 0),
					}
				: undefined;
		})
		.filter((result): result is ScoredRecipe => result !== undefined)
		.sort(
			(a, b) =>
				b.score - a.score ||
				a.recipe.title.localeCompare(b.recipe.title, undefined, {
					sensitivity: "base",
				}),
		)
		.slice(0, MAX_RESULTS);
}

export function RecipeSearch() {
	const [isFocused, setIsFocused] = useState(false);
	const [query, setQuery] = useState("");
	const normalizedQuery = query.trim();
	const canSearch = normalizedQuery.length >= MIN_QUERY_LENGTH;
	const searchIndex = useQuery({
		...recipeSearchIndexQuery,
		enabled: isFocused,
	});
	const recipeIndex = useQuery({ ...recipeSlugIndexQuery, enabled: isFocused });

	const keywordDocuments = useMemo(
		() =>
			Object.entries(searchIndex.data ?? {}).map(([term, slugs]) => ({
				term: term.toLowerCase(),
				slugs,
			})),
		[searchIndex.data],
	);
	const recipes = useMemo(
		() => Object.values(recipeIndex.data ?? {}),
		[recipeIndex.data],
	);
	const results = useMemo(
		() =>
			canSearch && keywordDocuments.length > 0 && recipes.length > 0
				? findRecipes(normalizedQuery, keywordDocuments, recipes)
				: [],
		[canSearch, keywordDocuments, normalizedQuery, recipes],
	);

	return (
		<div className="recipe-search">
			<label className="sr-only" htmlFor="recipe-search-input">
				Search recipes
			</label>
			<input
				id="recipe-search-input"
				className="recipe-search-input"
				type="search"
				value={query}
				onChange={(event) => setQuery(event.currentTarget.value)}
				onFocus={() => setIsFocused(true)}
				onBlur={(event) => {
					if (
						!event.currentTarget.parentElement?.contains(
							event.relatedTarget as Node | null,
						)
					) {
						setIsFocused(false);
					}
				}}
				placeholder="Search recipes…"
				autoComplete="off"
			/>
			{isFocused && canSearch && (
				<div className="recipe-search-results">
					{(searchIndex.isPending || recipeIndex.isPending) && (
						<p className="search-message">Loading recipes…</p>
					)}
					{(searchIndex.isError || recipeIndex.isError) && (
						<p className="search-message" role="alert">
							Recipe search is temporarily unavailable.
						</p>
					)}
					{searchIndex.isSuccess && recipeIndex.isSuccess && (
						<ul>
							{results.map(({ recipe }) => (
								<li key={recipe.slug}>
									<Link
										to="/recipes/$slug"
										params={{ slug: recipe.slug }}
										onClick={() => setIsFocused(false)}
									>
										{recipe.title}
									</Link>
								</li>
							))}
							{results.length === 0 && (
								<li className="search-message">No matching recipes found.</li>
							)}
						</ul>
					)}
				</div>
			)}
		</div>
	);
}
