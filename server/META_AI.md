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

Ember handles Mentor, vocabulary, flashcards and lecture generation by default.
Spark handles quiz generation. The optional `META_LECTURE_MODEL=muse-spark-1.3`
changes only lecture generation; `META_LECTURE_REASONING_EFFORT=low` increases
lecture reasoning (default: minimal). Structured outputs use the documented Chat Completions schema format,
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

## Optional Azure Speech (Vietnamese female voice)

1. In the Azure portal, create **Speech** (Speech Services), select a supported
   region and choose **Free F0** only. Do not choose a paid tier.
2. Open the Speech resource: **Keys and Endpoint**. Copy either resource key and
   the resource's actual region identifier (e.g., `southeastasia`).
3. On the Render **backend** service, add these variables and save:

```dotenv
AZURE_SPEECH_KEY=
AZURE_SPEECH_REGION=southeastasia
```

Replace the example region with the resource's actual region. Keep the key
private and do not add it to Vercel or the client bundle.
4. After the backend is deployed, open Mentor and choose a voice directly in
   the **Giọng đọc** dropdown. Hoài My is the default; Ava and Emma are
   multilingual neural female voices configured to speak Vietnamese. The
   server allows only these fixed Azure voice IDs. No provider configuration
   is shown to learners; the selected voice is saved automatically.
5. Without Azure configuration, the dropdown shows configured VieNeu and/or
   installed Vietnamese browser voices. Google Translate and Google Cloud
   are not automatically selected. The system does not send an Azure
   request until a learner actually asks to play speech.

F0 is a limited free quota, not unlimited usage; check the Azure portal for
actual resource tier, quotas and usage. The application cannot verify that the
configured key belongs to F0. No live Azure calls were made during testing.

Reference: https://learn.microsoft.com/azure/ai-services/speech-service/rest-text-to-speech
