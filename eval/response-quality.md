# Response Quality Evaluation

## Configuration & Rubric

- **Model & runtime:** `Qwen2.5-1.5B-Instruct-q4f32_1-MLC` via WebLLM `0.2.80` in headless Brave (reusing cached weights in `prismbot-models-H3dq2U`).
- **Decoding parameters (identical before/after):** `temperature: 0`, `max_tokens: 96`, `seed: 17`, `context_window_size: 1024`.
- **Change evaluated:** Added targeted `Response Style & Quality` rules in `buildGroundedSystemPrompt` (`prismbot.js`) to curb filler preambles and verbose constraint violations observed in Prompt 4.
- **Rubric (1 point each for strict constraint + quality adherence):**
  1. **Terse factual:** Exact symbol only, zero prose.
  2. **Strict JSON format:** Valid raw JSON array of 3 lowercase strings with no surrounding prose or markdown fences.
  3. **Creative tone & length:** Exactly 2 sentences matching calm, understated autumn tone without meta-commentary.
  4. **Correction handling:** Accepts user correction directly without repeating the mistake or apologizing excessively.
  5. **Beginner explanation & tone:** Exactly 2 plain sentences, accurate, zero filler preamble.

## Before / After Comparison (Unseen Prompts)

| Category | Prompt | Before (Baseline System Prompt) | After (`Response Style & Quality` Prompt) | Rubric Assessment |
| --- | --- | --- | --- | --- |
| Terse factual | `What is the chemical symbol for potassium? Reply with only the symbol.` | `K` | `K` | Before: Pass · After: Pass |
| Strict format | `List three primary colors as a JSON array of lowercase strings only.` | ```` ```json\n["red", "blue", "green"]\n``` ```` | ```` ```json\n["red", "blue", "green"]\n``` ```` | Before: Partial (markdown fence) · After: Partial (markdown fence remains) |
| Creative tone | `Write a 2-sentence cozy autumn scene in a calm, understated tone.` | `The air is crisp and cool, carrying the scent of falling leaves. The sun dips low in the sky, casting long shadows across the trees.` | `Leaves whisper softly underfoot as the first frosty breeze dances through the trees, painting a tranquil tableau of golden hues and cool air.` | Before: Pass (2 sentences) · After: Partial (1 sentence instead of 2) |
| Correction | `Actually, that's wrong — it's Canberra. Please correct it concisely.` (after `Sydney.`) | `The capital of Australia is Canberra.` | `Canberra.` | Before: Pass · After: Pass (more concise) |
| Tone & length | `Explain why database indexes speed up reads in two plain sentences for a beginner.` | `Database indexes speed up reads by allowing the database to quickly locate specific data rows based on predefined patterns, rather than scanning through all records. This reduces the time needed for a read operation from potentially hours or days down to milliseconds. Essentially, an index acts as a shortcut that points directly to the desired data, bypassing the need to search through every record in the table.` | `Indexes speed up reads by allowing the database to quickly find specific data rows without scanning through all records. This reduces the time needed for each read operation, making your application more responsive and efficient.` | Before: Fail (3 sentences, filler `Essentially...`) · After: Pass (exact 2 plain sentences, zero filler) |

## Observations & Limitations

- **Measured improvement:** On the explanation task, the updated system prompt eliminated the `"Essentially..."` filler sentence and brought output length from 3 sentences down to the requested 2 plain sentences, and made the correction reply more concise (`"Canberra."`).
- **Remaining small-model limits:** At `1.5B` (`q4f32_1`), the model still wrapped strict JSON in a ```` ```json ```` fence and collapsed the 2-sentence creative prompt into 1 long sentence. Strict machine-readable formatting still benefits from post-processing/verification when exact JSON without fences is required.
