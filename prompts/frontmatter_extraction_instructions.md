# Overview

Your task is to extract the corrections, introduction, and acknowledgement from the transcribed text of a cookbook's frontmatter.

# Input

You will receive a dump of the transcribed text of the OCR results of the initial pages of a scanned cookbook.

# Output

For your output, provide markdown-formatted strings consisting of the text of the `corrections`, `introduction`, and `frontmatter`. You should clean up the formatting of the text as follows:

1. Combine multiple lines that are part of the same paragraph into a single line. In some cases, you will have to use your judgement to attach a floating line to a preceding or following paragraph.
2. Always separate paragraphs by a single empty line. That is to say, the end of each paragraph should be followed by two endlines. There shoud NEVER be two empty lines in a row.
3. Lists should not have extra empty lines between items. That is to say, each list item before the end of the list should be followed by exactly one endline.
4. Remove the header line and do not include it in your output.
5. Format the corrections as a nested, unordered list. The top level are the lines with page numbers indicated. The specific update lines should be a nested list underneath. Note that when it says "2. ...." this refers to an update to step 2. Rephrase the list item for that specific update explicitly, "In step 2, ...".
