import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export function MarkdownContent({ content }: { content: string }) {
	return (
		<div className="prose cookbook-markdown">
			<ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml>
				{content}
			</ReactMarkdown>
		</div>
	);
}
