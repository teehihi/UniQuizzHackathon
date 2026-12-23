# AI provider configuration (Render)

On the **backend** Render service, Environment, set:

```dotenv
AI_PROVIDER=meta
META_API_KEY=
META_MODEL=muse-ember-1.1
META_COMPLEX_MODEL=muse-spark-1.3
AI_REQUEST_TIMEOUT_MS=45000
```

Paste your own Meta Model API key into the secret field, not Git or the frontend.
Do not enable a fallback unless you have an active Gemini key/model and want data
sent to that provider too. If desired, add:

```dotenv
AI_FALLBACK_PROVIDER=gemini
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.5-flash-lite
```

Omit AI_FALLBACK_PROVIDER (or remove it) for Meta-only operation. Existing Gemini
installations without a Meta key stay on Gemini. TTS configuration is independent.
Use Meta Standard mode; the application does not provide any tools or learner
identifiers to the model and requests no completion storage.

Ember handles Mentor, vocabulary and flashcards. Spark handles lecture generation
and quiz. Structured outputs use the documented Chat Completions schema format,
with existing application validators. Retries are bounded; only explicit
fallback is used. Network/provider errors do not include API response bodies.

Lecture re-uploads from the same user reuse exact content only when no fallback
provider is configured; URL content is always fetched again. Each successful
upload still saves a new lecture history record.

Official references:
- https://dev.meta.ai/docs/muse-ember
- https://dev.meta.ai/docs/muse-spark
- https://dev.meta.ai/docs/api-reference/chat-completions/create-chat-completion
- https://dev.meta.ai/docs/cookbook/structured-output

Tests: `node --test tests/aiProvider.test.js tests/lectureAnalysis.test.js`.
These use synthetic data and mock providers; no real provider calls or billable
usage. Verify credentials and requests after deploying on Render.
