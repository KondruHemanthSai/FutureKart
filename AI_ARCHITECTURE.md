# AI Architecture (Current State)

## Predictive model

- `services/ml-service/app.py` loads a serialized scikit-learn pipeline from `inventory_forecast_pipeline.pkl` using `joblib`.
- `/predict` and `/bulk_predict` accept category and three lag values. Features include current month/week, lags, a three-period rolling mean, and one-hot category input.
- The service returns a point estimate only. No confidence interval, baseline comparison, model evaluation endpoint, training-data provenance, or leakage audit was identified.
- The repository does not contain a reproducible training pipeline or model card. The pickle artifact must be treated as trusted executable content and versioned/scanned accordingly.

## Business assistant

- The browser-side OpenAI-compatible API call has been removed to avoid shipping a provider key and sending tenant data directly from the browser.
- Current answers use deterministic local rules over a client-provided stock summary. They are not RAG, do not cite source records, and do not support exact financial queries.
- Unsupported fixed seasonal/discount percentages were removed. Forecast questions now state that a forecast is unavailable.

## Not implemented

Document ingestion/OCR, embeddings/vector database, hybrid retrieval, citations, tenant/role-aware retrieval, conversation storage, tool calling, evaluation datasets, agent execution, approval workflows, and AI cost monitoring were not identified.

## Safety requirements for future AI work

Keep provider credentials server-side. Use authorized read-only backend tools for exact data, tenant/role filtering before retrieval, citations, prompt-injection defenses, deterministic financial calculations, evaluation datasets, and human approval before any record-changing action.
