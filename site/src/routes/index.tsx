import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { MarkdownContent } from "../components/markdown-content";
import {
	acknowledgementsQuery,
	introductionQuery,
	recipeSlugIndexQuery,
	sectionIndexQuery,
} from "../lib/cookbook-data";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
	const sectionsQuery = useQuery(sectionIndexQuery);
	const recipesQuery = useQuery(recipeSlugIndexQuery);
	const introduction = useQuery(introductionQuery);
	const acknowledgements = useQuery(acknowledgementsQuery);

	const hasError =
		sectionsQuery.isError ||
		recipesQuery.isError ||
		introduction.isError ||
		acknowledgements.isError;
	const isLoading =
		sectionsQuery.isPending ||
		recipesQuery.isPending ||
		introduction.isPending ||
		acknowledgements.isPending;

	const sections = Object.values(sectionsQuery.data ?? {}).sort(
		(a, b) => a.section - b.section,
	);
	const recipes = Object.values(recipesQuery.data ?? {});

	return (
		<div className="home-page" id="top">
			<section className="cookbook-hero island-shell">
				{/*<p className="island-kicker">A family collection</p>*/}
				<h1 className="display-title">
					Aunt May&apos;s Brownies and other Good Things to Eat
				</h1>
				<p className="dedication">
					Prepared in honor of May Lazer&apos;s 80th Birthday, September 14,
					1997.
				</p>
			</section>

			{hasError ? (
				<p className="load-error" role="alert">
					The cookbook could not be loaded. Please refresh to try again.
				</p>
			) : isLoading ? (
				<output className="loading-note">Opening the cookbook…</output>
			) : (
				<>
					<section
						className="text-section island-shell"
						aria-labelledby="introduction-heading"
					>
						<h2 id="introduction-heading" className="display-title">
							Introduction
						</h2>
						<MarkdownContent content={introduction.data ?? ""} />
					</section>

					<section
						className="text-section island-shell"
						aria-labelledby="acknowledgement-heading"
					>
						<h2 id="acknowledgement-heading" className="display-title">
							Acknowledgements
						</h2>
						<MarkdownContent content={acknowledgements.data ?? ""} />
					</section>

					<section
						className="toc-section island-shell"
						id="table-of-contents"
						aria-labelledby="toc-heading"
					>
						<div className="toc-heading-row">
							<div>
								{/*<p className="island-kicker">Browse the collection</p>*/}
								<h2 id="toc-heading" className="display-title">
									Table of contents
								</h2>
							</div>
							<span className="recipe-count">{recipes.length} recipes</span>
						</div>
						<div className="toc-groups">
							{sections.map((section) => {
								const sectionRecipes = recipes
									.filter((recipe) => recipe.section === section.slug)
									.sort((a, b) =>
										a.title.localeCompare(b.title, undefined, {
											sensitivity: "base",
										}),
									);

								return (
									<details className="toc-group" key={section.slug}>
										<summary>
											<span>{section.title}</span>
											<span className="section-count">
												{sectionRecipes.length} recipes
											</span>
										</summary>
										<ul>
											{sectionRecipes.map((recipe) => (
												<li key={recipe.slug}>
													<Link
														to="/recipes/$slug"
														params={{ slug: recipe.slug }}
													>
														{recipe.title}
													</Link>
												</li>
											))}
										</ul>
									</details>
								);
							})}
						</div>
					</section>
				</>
			)}
		</div>
	);
}
