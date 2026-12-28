import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { MarkdownContent } from "../../components/markdown-content";
import {
	recipeSlugIndexQuery,
	recipeTextQuery,
	sectionIndexQuery,
} from "../../lib/cookbook-data";

export const Route = createFileRoute("/recipes/$slug")({
	component: RecipePage,
});

function RecipePage() {
	const { slug } = Route.useParams();
	const recipeIndex = useQuery(recipeSlugIndexQuery);
	const sectionIndex = useQuery(sectionIndexQuery);
	const recipe = recipeIndex.data?.[slug];
	const recipeText = useQuery({
		...recipeTextQuery(slug),
		enabled: recipe !== undefined,
	});

	if (recipeIndex.isPending) {
		return <output className="loading-note">Loading recipe…</output>;
	}

	if (recipeIndex.isError) {
		return (
			<p className="load-error" role="alert">
				The recipe index could not be loaded. Please refresh to try again.
			</p>
		);
	}

	if (!recipe) {
		return (
			<section className="recipe-card island-shell">
				<p className="island-kicker">Recipe not found</p>
				<h1 className="display-title">We couldn&apos;t find that recipe.</h1>
				<Link to="/" hash="table-of-contents">
					Back to the table of contents
				</Link>
			</section>
		);
	}

	return (
		<article className="recipe-card island-shell">
			<Link className="back-link" to="/" hash="table-of-contents">
				← Back to the table of contents
			</Link>
			<header className="recipe-heading">
				{sectionIndex.data?.[recipe.section] && (
					<p className="island-kicker">
						{sectionIndex.data[recipe.section].title}
					</p>
				)}
				<h1 className="display-title">{recipe.title}</h1>
				{recipe.subtitle_or_note && (
					<p className="recipe-subtitle">{recipe.subtitle_or_note}</p>
				)}
			</header>

			{recipeText.isPending ? (
				<output className="loading-note">Loading recipe…</output>
			) : recipeText.isError ? (
				<p className="load-error" role="alert">
					The recipe text could not be loaded. Please try again later.
				</p>
			) : (
				<MarkdownContent content={recipeText.data} />
			)}
		</article>
	);
}
