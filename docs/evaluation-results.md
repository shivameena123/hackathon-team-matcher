# HackMatch Matching Engine Evaluation

These results use the matching service's pure scoring and ranking functions with in-memory sample data. No database connection or write is used.

## Scenario results

| Scenario | Missing skills | Expected top candidate | Actual top candidate | Expected candidate rank | Result |
|---|---|---|---|---:|---|
| Clear full-stack fit | React, Node.js, MongoDB | Aarav Mehta | Aarav Mehta | 1 | Pass |
| Interests decide close matches | Python, SQL | Kabir Rao | Kabir Rao | 1 | Pass |
| Projects balance skill coverage | React, Node.js, MongoDB | Ishaan Das | Meera Iyer | 2 | Fail |
| Skill spelling variants | Node.js, React | Nisha Kapoor | Nisha Kapoor | 1 | Pass |
| Busy strongest candidate excluded | Python, Machine Learning | Vikram Joshi | Vikram Joshi | 1 | Pass |
| Already assigned candidate excluded | Java, SQL | Arjun Nair | Arjun Nair | 1 | Pass |
| No requirements | — | — | No candidates (no requirements) | Not applicable | Pass |
| Full coverage tie uses name | TypeScript, CSS | Aisha Verma | Aisha Verma | 1 | Pass |
| No interests listed | Go, Docker | Leela Bose | Leela Bose | 1 | Pass |
| Larger candidate pool | React, Python, PostgreSQL | Maya Kulkarni | Maya Kulkarni | 1 | Pass |

## Overall ranking metrics

- Top-1 accuracy: **88.9%**
- Top-3 accuracy: **100.0%**
- Average rank of expected candidate: **1.11**

## Candidate exclusion checks

| Rule | Result |
|---|---|
| Busy candidate | Pass |
| Already in a team for this event | Pass |
| Leader or current team member | Pass |

## Weight comparison

| Weights | Top-1 accuracy | Top-3 accuracy |
|---|---:|---:|
| Current 60/20/20 | 88.9% | 100.0% |
| Coverage 100/0/0 | 66.7% | 100.0% |
| Balanced 34/33/33 | 100.0% | 100.0% |
| Interest + experience 0/50/50 | 100.0% | 100.0% |

## How to read this

Top-1 means the expected student ranked first. Top-3 means they appeared among the first three. A lower average rank is better. The weight comparison reruns the same scenarios with different emphasis on skill coverage, interests, and experience; it shows how these examples respond to those choices, not a universal proof that one set of weights is best.

## Limits

These scenarios are hand-made, the sample is small, and this is not a user study. Real student preferences and team outcomes may differ.
