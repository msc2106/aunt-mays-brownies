import { Link } from "@tanstack/react-router";
import { RecipeSearch } from "./recipe-search";

export function SiteHeader() {
	return (
		<header className="site-header">
			<div className="site-header-inner">
				<Link className="site-brand" to="/" hash="top">
					<span className="brand-mark" aria-hidden="true">
						✿
					</span>
					<span>Aunt May’s Brownies</span>
				</Link>
				<div className="header-tools">
					<RecipeSearch />
					<nav className="site-nav" aria-label="Main menu">
						<Link to="/" hash="top">
							Home
						</Link>
						<Link to="/" hash="table-of-contents">
							Table of contents
						</Link>
					</nav>
				</div>
			</div>
		</header>
	);
}
