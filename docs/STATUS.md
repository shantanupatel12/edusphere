# Status against the 15 assessments

| # | Assessment | Status | Missing |
| --- | --- | --- | --- |
| 01 | Frontend | Mostly done | Full course-builder editing (one quiz question per form), accessibility audit, assistant streaming |
| 02 | Backend APIs | Mostly done | Editing and deleting courses and lessons, assignment authoring |
| 03 | Data model | Partial | Prerequisites between courses, rubric scores, pgvector, numbered migrations |
| 04 | Authorization | Mostly done | Screen to assign assessors; wider prompt-injection tests |
| 05 | Python utilities | Partial | CSV import, rubric aggregation, benchmark, AI pipeline |
| 06 | FastAPI analytics | Partial | Cohort metrics, separate AI service |
| 07 | Progress engine | Partial | Deadline authoring, re-evaluation, LangGraph agent |
| 08 | Integrations | Missing | Video provider, object storage, email, calendar, payment, MCP |
| 09 | Docker | Partial | Redis, workers. Compose stack not run yet |
| 10 | Git governance | Missing | Branch protection, pull request reviews, history |
| 11 | CI/CD | Partial | Workflow not run on GitHub yet; no staging or release step |
| 12 | Testing | Partial | AI evaluation dataset |
| 13 | API docs | Missing | OpenAPI and Postman |
| 14 | Deployment | Prepared | Not deployed; no backups or monitoring |
| 15 | Incident simulation | Missing | RCA reports |

The assistant is a mock: it quotes matching sentences from unlocked lessons. A real model is optional and untested.
