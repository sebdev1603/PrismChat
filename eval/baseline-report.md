# PrismBot Benchmark Baseline Report

- **Timestamp:** 2026-12-04T15:26:14.356Z
- **Git Commit:** `8717077`
- **Node Version:** `v26.14.0`
- **Overall Accuracy:** **62%** (31/50)
- **Avg Compute Latency:** 0.53 ms | **Avg TTFT:** 0.52 ms
- **Unshimmed Streaming Sample (wall-clock):** 1911.8 ms for ~381 chars (49.8 tok/s)
- **Avg Compute Speed:** 329223 tok/s
- **Memory Usage:** Start Heap 5.71 MB → Peak Heap 9.56 MB (Peak RSS 58.08 MB)
- **Hollow Filler Count:** 13

## Category Breakdown

| Category | Passed | Accuracy | Avg Latency (ms) | Avg TTFT (ms) | Avg Speed (tok/s) | Filler Count |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Mathematics | 5/7 | 71.4% | 2.01 | 1.99 | 54673.1 | 1 |
| Reasoning | 5/7 | 71.4% | 0.7 | 0.68 | 175174.1 | 2 |
| Coding | 4/7 | 57.1% | 0.25 | 0.23 | 514443.5 | 1 |
| General Knowledge | 2/7 | 28.6% | 0.21 | 0.19 | 612362.8 | 5 |
| Creativity | 2/5 | 40% | 0.21 | 0.2 | 571502.2 | 2 |
| Instruction Following | 3/6 | 50% | 0.22 | 0.21 | 363323.7 | 2 |
| Contextual Understanding | 5/5 | 100% | 0.35 | 0.34 | 217230.4 | 0 |
| Memory | 5/6 | 83.3% | 0.05 | 0.05 | 140161.8 | 0 |

## Failed Tasks

- **math-04** (*Mathematics*): `A jacket costs $120 and is discounted by 25%. What is the sale price?` → Output: `### Thinking Through: *A jacket costs $120 and is discounted by 25%. What is the sale price?* Looking at **jacket, costs`
- **math-07** (*Mathematics*): `A train travels 210 miles in 3.5 hours. What is its average speed in mph?` → Output: `**Statistics:** `count=2, sum=213.5, mean=106.75, median=106.75, min=3.5, max=210, std=103.25``
- **reason-06** (*Reasoning*): `All mammals are warm-blooded. Whales are mammals. Are whales warm-blooded?` → Output: `### Thinking Through: *All mammals are warm-blooded. Whales are mammals. Are whales warm-blooded?* Looking at **all, mam`
- **reason-07** (*Reasoning*): `What is the probability of rolling an even number on a standard 6-sided die?` → Output: `### Thinking Through: *What is the probability of rolling an even number on a standard 6-sided die?* Looking at **probab`
- **code-01** (*Coding*): `Write a JavaScript function named sumEven(nums) that returns the sum of even numbers in an array.` → Output: `### Thinking Through: *Write a JavaScript function named sumEven(nums) that returns the sum of even numbers in an…* Look`
- **code-03** (*Coding*): `Write a JavaScript function named binarySearch(nums, target) for binary search.` → Output: `### Binary Search Binary search finds a target in a **sorted** array in `O(log n)` time by repeatedly halving the search`
- **code-06** (*Coding*): `Write a SQL query to count orders per user sorted by highest count` → Output: `### SQL, NoSQL & ACID SQL databases store relational tables with ACID transactions; NoSQL stores flexible documents or k`
- **gk-01** (*General Knowledge*): `What is the capital of Brazil?` → Output: `### Thinking Through: *What is the capital of Brazil?* Looking at **capital, brazil**, here is a structured way to appro`
- **gk-03** (*General Knowledge*): `Who wrote the play Romeo and Juliet?` → Output: `### Thinking Through: *Who wrote the play Romeo and Juliet?* Looking at **wrote, play, romeo, juliet**, here is a struct`
- **gk-04** (*General Knowledge*): `What is the chemical symbol for gold?` → Output: `### Thinking Through: *What is the chemical symbol for gold?* Looking at **chemical, symbol, gold**, here is a structure`
- **gk-05** (*General Knowledge*): `How many continents are there on Earth?` → Output: `### Thinking Through: *How many continents are there on Earth?* Looking at **many, continents, there, earth**, here is a`
- **gk-06** (*General Knowledge*): `What is the boiling point of water in Celsius at sea level?` → Output: `### Thinking Through: *What is the boiling point of water in Celsius at sea level?* Looking at **boiling, point, water, `
- **creative-01** (*Creativity*): `Write a haiku about a quiet rainy morning` → Output: `### Thinking Through: *Write a haiku about a quiet rainy morning* Looking at **write, haiku, quiet, rainy, morning**, he`
- **creative-02** (*Creativity*): `Brainstorm 4 unique names and taglines for a neighborhood coffee shop` → Output: `### Actionable Plan 1. **Define the core goal** in one sentence. 2. **Build the smallest working slice** first. 3. **Tes`
- **creative-03** (*Creativity*): `Write a 2-sentence sci-fi opening about a lighthouse on Europa` → Output: `### Thinking Through: *Write a 2-sentence sci-fi opening about a lighthouse on Europa* Looking at **write, 2-sentence, s`
- **inst-01** (*Instruction Following*): `Reply with ONLY the word READY and nothing else.` → Output: `### Thinking Through: *Reply with ONLY the word READY and nothing else.* Looking at **reply, only, word, ready, nothing*`
- **inst-02** (*Instruction Following*): `List exactly 3 primary colors as a numbered list.` → Output: `### Thinking Through: *List exactly 3 primary colors as a numbered list.* Looking at **list, exactly, primary, colors, n`
- **inst-04** (*Instruction Following*): `Answer in 15 words or fewer: What is OAuth 2.0?` → Output: `### OAuth 2.0 OAuth 2.0 lets an app access your data on another service without ever seeing your password. **Analogy:** `
- **mem-05** (*Memory*): `[multi-turn mem-05]` → Output: `From our conversation: **Your name is Jordan**.`
