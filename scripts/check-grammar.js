import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { Dialect, LocalLinter } from "harper.js";
import { binary } from "harper.js/binary";

/** finds all markdown files in repo */
function findMarkdownFiles() {
	const output = execFileSync(
		"git",
		["ls-files", "-z", "--cached", "--others", "--exclude-standard", "*.md"],
		{ encoding: "utf8" },
	);
	// filter out files tracked by git but deleted
	return [...new Set(output.split("\0"))].filter((f) => f && existsSync(f));
}

// to run on specific file(s), add them as arguments
const args = process.argv.slice(2);
const files = args.length > 0 ? args : findMarkdownFiles();

// setup linter rules
const linter = new LocalLinter({ binary, dialect: Dialect.American });
await linter.setLintConfig({
	...(await linter.getLintConfig()),
	SpellCheck: false,
});

let issueCount = 0;
for (const file of files) {
	const text = readFileSync(file, "utf8");
	const characters = Array.from(text); // Harper counts code points, not UTF-16 units
	const results = await linter.organizedLints(text, { language: "markdown" });

	const issues = Object.entries(results)
		.flatMap(([rule, lints]) => lints.map((lint) => ({ rule, lint })))
		.sort((a, b) => a.lint.span().start - b.lint.span().start);

	for (const { rule, lint } of issues) {
		const before = characters.slice(0, lint.span().start).join("").split("\n");
		const line = before.length;
		const column = before.at(-1).length + 1;
		const problem = JSON.stringify(lint.get_problem_text());

		issueCount++;
		console.error(
			`${file}:${line}:${column} - ${problem}: ${lint.message()} [${rule}]`,
		);
	}
}

console.log(
	`Grammar: ${files.length} file(s) checked, ${issueCount} issue(s) found.`,
);

// if 0 issues, return 0, otherwise return 1
process.exitCode = Math.min(issueCount, 1);
