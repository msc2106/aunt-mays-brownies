import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import Fuse from "fuse.js";
import { type KeyboardEvent, useMemo, useState } from "react";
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
	const [activeResultIndex, setActiveResultIndex] = useState<number | null>(
		null,
	);
	const navigate = useNavigate();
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
	const isResultsOpen = isFocused && canSearch;
	const hasResultsList =
		isResultsOpen &&
		searchIndex.isSuccess &&
		recipeIndex.isSuccess &&
		results.length > 0;
	const activeResult =
		activeResultIndex === null ? undefined : results[activeResultIndex];

	function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
		if (event.key === "Escape") {
			setIsFocused(false);
			setActiveResultIndex(null);
			return;
		}

		if (!isResultsOpen || results.length === 0) return;

		if (event.key === "ArrowDown") {
			event.preventDefault();
			setActiveResultIndex((current) =>
				current === null ? 0 : Math.min(current + 1, results.length - 1),
			);
		} else if (event.key === "ArrowUp") {
			event.preventDefault();
			setActiveResultIndex((current) =>
				current === null ? results.length - 1 : Math.max(current - 1, 0),
			);
		} else if (event.key === "Enter" && activeResult) {
			event.preventDefault();
			setIsFocused(false);
			setActiveResultIndex(null);
			void navigate({
				to: "/recipes/$slug",
				params: { slug: activeResult.recipe.slug },
			});
		}
	}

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
				role="combobox"
				aria-autocomplete="list"
				aria-expanded={isResultsOpen}
				aria-controls={hasResultsList ? "recipe-search-results" : undefined}
				aria-activedescendant={
					activeResult ? `recipe-search-result-${activeResultIndex}` : undefined
				}
				onChange={(event) => {
					setQuery(event.currentTarget.value);
					setIsFocused(true);
					setActiveResultIndex(null);
				}}
				onKeyDown={handleKeyDown}
				onFocus={() => setIsFocused(true)}
				onBlur={(event) => {
					if (
						!event.currentTarget.parentElement?.contains(
							event.relatedTarget as Node | null,
						)
					) {
						setIsFocused(false);
						setActiveResultIndex(null);
					}
				}}
				placeholder="Search recipes…"
				autoComplete="off"
			/>
			{isResultsOpen && (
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
						<>
							{results.length > 0 && (
								<div
									id="recipe-search-results"
									className="recipe-search-options"
									role="listbox"
								>
									{results.map(({ recipe }, index) => (
										<Link
											key={recipe.slug}
											id={`recipe-search-result-${index}`}
											role="option"
											aria-selected={index === activeResultIndex}
											tabIndex={-1}
											to="/recipes/$slug"
											params={{ slug: recipe.slug }}
											onClick={() => {
												setIsFocused(false);
												setActiveResultIndex(null);
											}}
										>
											{recipe.title}
										</Link>
									))}
								</div>
							)}
							{results.length === 0 && (
								<p className="search-message">No matching recipes found.</p>
							)}
						</>
					)}
				</div>
			)}
		</div>
	);
}
