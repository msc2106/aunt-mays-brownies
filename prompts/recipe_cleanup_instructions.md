# Overview

Your task is to clean up the formatting and extract structured data for a scanned recipe from a cookbook.

# Input

Your input will consist on opening line indicating the pages in the original book, followed by the text of the markdown-formatted results of OCR on the scanned pages of a recipe from a cookbook.

# Output

Your output should consist of the following:

- `title`: The title of the recipe, in title case. This should not include attributions and notes that will sometimes appear alongside the title (which belong in the subtitle) but it should include alternative names. For example, a paranthetical "Aunt Shirley" is an attribution and should be included in the subtitle.
- `slug`: A url-safe string to identify the recipe. Should generally consist of the title in all lower case with dashes instead of spaces, e.g. `the-brownies`.
- `subtitle_or_note`: Any paranthetical attribution or contextual comment that appears at the top of the recipe, before the main text, combined into a single paragraph. This will include name like "Aunt Shirley" or a phrase or few sentences about where the recipe comes from. Attributions should be rephrased, without parantheses, e.g. "From Aunt Shirley." To combine an attribution and other subtitle or notes, put the attribution first, with a period, then the rest.
- `text`: markdown-formatted text of the entire recipe except for the title and the contents of `subtitle_or_note`. See the rules for markdown formatting below. If the pages of this recipe correspond to any corrections, incporporate those corrections into the text you output.
- `ingredients`: separately, also provide a list of all ingredients in the recipe, including the `item`, the `quantity` (if provided, converting fractions to decimals), the `unit` (if provided), and any `notes`. For example, `4 eggs (extra large)` should become:
```json
{
  "item": "eggs",
  "quantity": 4,
  "unit": null,
  "notes": "extra large"
}
```
- `keywords`: A list of between 1 and 5 relevant search terms for this recipe, including categories (if these don't appear in the title), major ingredients (if they do not appeare in the title), and qualities. E.g. a recipe titled `meringues` should include a keyword `cookies`. Never include words from the title or the whole title in keywords.

## Rules for markdown formatting

1. Combine multiple lines that are part of the same paragraph into a single line. In some cases, you will have to use your judgement to attach a floating line to a preceding or following paragraph.
2. Always separate paragraphs by exactly one empty line. That is to say, each paragraph should be followed by exactly 2 endlines. There should never be 2 empty lines.
3. Lists should not have extra empty lines between items. That is to say, each list item before the last should be followed by exactly 1 endline.
4. Convert any fractions into decimals. Always use `&deg;` for the degree symbol, and convert any other text intended to represent degrees to use it.
5. Never use mathjax syntax. Replace it with unicode equivalents or plain text. E.g. `an \(8'''' \times 11\frac{1}{2}''''\) pan` could be `an 8-by-11.5-inch pan`.
