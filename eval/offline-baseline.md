# PrismBot local tools benchmark

Node, local tools only, network stubbed, wall-clock timing. Speed measures visible characters per second over the entire turn. Neural generation and GPU memory are unmeasured.

- **Timestamp:** 2026-12-04T20:28:41.118Z
- **Git Commit:** `9045fb8`
- **Node Version:** `v24.22.3`
- **Overall Accuracy:** **42%** (21/50)
- **Avg Response Latency:** 0.99 ms | **Avg First Visible Text:** 0.99 ms
- **Unshimmed Streaming Sample (wall-clock):** 14.1 ms for ~273 chars (19383.6 chars/s)
- **Avg Response Speed:** 620510.6 chars/s
- **Memory Usage:** Start Heap 5.64 MB → Peak Heap 9.47 MB (Peak RSS 63.75 MB)
- **Hollow Filler Count:** 0

## Category Breakdown

| Category | Passed | Accuracy | Avg Latency (ms) | Avg First Visible Text (ms) | Avg Speed (chars/s) | Filler Count |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Mathematics | 5/7 | 71.4% | 3.67 | 3.67 | 183360.4 | 0 |
| Reasoning | 3/7 | 42.9% | 1.21 | 1.21 | 366789.6 | 0 |
| Coding | 0/7 | 0% | 0.59 | 0.59 | 601098.8 | 0 |
| General Knowledge | 1/7 | 14.3% | 0.37 | 0.37 | 736006.1 | 0 |
| Creativity | 0/5 | 0% | 0.36 | 0.36 | 890941.5 | 0 |
| Instruction Following | 3/6 | 50% | 0.33 | 0.33 | 679181.4 | 0 |
| Contextual Understanding | 4/5 | 80% | 0.77 | 0.77 | 388990.7 | 0 |
| Memory | 5/6 | 83.3% | 0.15 | 0.15 | 1223332.9 | 0 |

## Failed Tasks

- **math-04** (*Mathematics*): `A jacket costs $120 and is discounted by 25%. What is the sale price?` → Output: `No local or server language model is currently active to generate an open-ended response for **"A jacket costs $120 and `
- **math-07** (*Mathematics*): `A train travels 210 miles in 3.5 hours. What is its average speed in mph?` → Output: `**Statistics:** `count=2, sum=213.5, mean=106.75, median=106.75, min=3.5, max=210, std=103.25``
- **reason-04** (*Reasoning*): `A notebook and a pen cost $3.50 in total. The notebook costs $2.50 more than the pen. How much does the pen cost?` → Output: `No local or server language model is currently active to generate an open-ended response for **"A notebook and a pen cos`
- **reason-05** (*Reasoning*): `A bacteria colony doubles every day. If it fills a dish in 30 days, on which day was the dish half full?` → Output: `**Date Calculator:** `Sunday, 3 January 2027``
- **reason-06** (*Reasoning*): `All mammals are warm-blooded. Whales are mammals. Are whales warm-blooded?` → Output: `No local or server language model is currently active to generate an open-ended response for **"All mammals are warm-blo`
- **reason-07** (*Reasoning*): `What is the probability of rolling an even number on a standard 6-sided die?` → Output: `No local or server language model is currently active to generate an open-ended response for **"What is the probability `
- **code-01** (*Coding*): `What does JavaScript print for console.log([9, 20, 3].sort().join("|"))?` → Output: `No local or server language model is currently active to generate an open-ended response for **"What does JavaScript pri`
- **code-02** (*Coding*): `In Python, what value does len(set([7, 2, 7, 4, 2])) return? Give just the integer.` → Output: `No local or server language model is currently active to generate an open-ended response for **"In Python, what value do`
- **code-03** (*Coding*): `In SQL, count rows with a missing shipped_at in table parcels.` → Output: `No local or server language model is currently active to generate an open-ended response for **"In SQL, count rows with `
- **code-04** (*Coding*): `Give only the CSS selector for a button that has keyboard-visible focus.` → Output: `No local or server language model is currently active to generate an open-ended response for **"Give only the CSS select`
- **code-05** (*Coding*): `Why does accessing x.name when x is undefined throw a TypeError in JavaScript, and how do I fix it?` → Output: `No local or server language model is currently active to generate an open-ended response for **"Why does accessing x.nam`
- **code-06** (*Coding*): `Write a SQL query to count orders per user sorted by highest count` → Output: `No local or server language model is currently active to generate an open-ended response for **"Write a SQL query to cou`
- **code-07** (*Coding*): `What is the time complexity of binary search?` → Output: `No local or server language model is currently active to generate an open-ended response for **"What is the time complex`
- **gk-01** (*General Knowledge*): `What is the capital of Brazil?` → Output: `No local or server language model is currently active to generate an open-ended response for **"What is the capital of B`
- **gk-02** (*General Knowledge*): `What gas do plants absorb from the atmosphere for photosynthesis?` → Output: `No local or server language model is currently active to generate an open-ended response for **"What gas do plants absor`
- **gk-03** (*General Knowledge*): `Who wrote the play Romeo and Juliet?` → Output: `No local or server language model is currently active to generate an open-ended response for **"Who wrote the play Romeo`
- **gk-04** (*General Knowledge*): `What is the chemical symbol for gold?` → Output: `No local or server language model is currently active to generate an open-ended response for **"What is the chemical sym`
- **gk-05** (*General Knowledge*): `How many continents are there on Earth?` → Output: `No local or server language model is currently active to generate an open-ended response for **"How many continents are `
- **gk-06** (*General Knowledge*): `What is the boiling point of water in Celsius at sea level?` → Output: `No local or server language model is currently active to generate an open-ended response for **"What is the boiling poin`
- **creative-01** (*Creativity*): `Write a haiku about a quiet rainy morning` → Output: `No local or server language model is currently active to generate an open-ended response for **"Write a haiku about a qu`
- **creative-02** (*Creativity*): `Brainstorm 4 unique names and taglines for a neighborhood coffee shop` → Output: `No local or server language model is currently active to generate an open-ended response for **"Brainstorm 4 unique name`
- **creative-03** (*Creativity*): `Write a 2-sentence sci-fi opening about a lighthouse on Europa` → Output: `No local or server language model is currently active to generate an open-ended response for **"Write a 2-sentence sci-f`
- **creative-04** (*Creativity*): `Give an analogy explaining how browser caching works to a 10-year-old` → Output: `No local or server language model is currently active to generate an open-ended response for **"Give an analogy explaini`
- **creative-05** (*Creativity*): `Draft a short friendly welcome email for a new teammate joining our software team` → Output: `No local or server language model is currently active to generate an open-ended response for **"Draft a short friendly w`
- **inst-01** (*Instruction Following*): `Reply with ONLY the word READY and nothing else.` → Output: `No local or server language model is currently active to generate an open-ended response for **"Reply with ONLY the word`
- **inst-02** (*Instruction Following*): `List exactly 3 primary colors as a numbered list.` → Output: `No local or server language model is currently active to generate an open-ended response for **"List exactly 3 primary c`
- **inst-04** (*Instruction Following*): `Answer in 15 words or fewer: What is OAuth 2.0?` → Output: `No local or server language model is currently active to generate an open-ended response for **"Answer in 15 words or fe`
- **ctx-02** (*Contextual Understanding*): `[multi-turn ctx-02]` → Output: `No local or server language model is currently active to generate an open-ended response for **"Make that shorter"**. En`
- **mem-06** (*Memory*): `[multi-turn mem-06]` → Output: `No local or server language model is currently active to generate an open-ended response for **"What code editor do I li`
