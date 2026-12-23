# Mentor voice providers

The existing browser Web Speech, Google Cloud and legacy Translate engines remain
available. The application does not enable a new paid provider automatically.

## VieNeu TTS (self-hosted)

Start a trusted VieNeu-TTS v3 Turbo service (see its
[official repository](https://github.com/pnnbao97/VieNeu-TTS)). It exposes
`POST /v1/audio/speech` and can run on a suitable CPU or GPU.

For a local demo, from the VieNeu checkout:

```sh
uv run python -m apps.openai_speech
```

Set the following variables on the **UniQuizz backend** only:

```dotenv
TTS_PROVIDER=vieneu
VIENEU_TTS_BASE_URL=http://127.0.0.1:8000/v1
VIENEU_TTS_MODEL=vieneu-v3-turbo
VIENEU_TTS_VOICE=Mai Anh
VIENEU_TTS_TIMEOUT_MS=90000
# VIENEU_TTS_API_KEY=  # optional; store as a secret if your service requires it
```

Use HTTPS for remote deployments; restrict access to the TTS server and do not
publish an unauthenticated inference endpoint. The model is not bundled with
UniQuizz and has **not** been validated within Render Free's 512 MB RAM/0.1 CPU
allocation. Production needs a suitably provisioned, reachable service. A local
Mac TTS process is only reachable from a backend on that machine unless you
explicitly connect them through secure networking.

The authenticated status endpoint reports `vieNeuTTS` (configuration valid,
not a health probe) and `vieNeuVoice`. Call the authenticated
`POST /mentor/tts/vieneu-synthesize` with `{ "text": "Xin chào!" }` to receive
WAV audio. One request per backend process, 24 MiB output cap, 5000 characters,
and a configurable bounded timeout protect the service. On failure the client
can use a Vietnamese browser voice or an existing configured provider.
The endpoint and voice are server-controlled; clients cannot override them.

## Google Cloud TTS

Existing Google credentials setup is unchanged. For a new Vietnamese female
default voice the backend accepts:

```dotenv
GOOGLE_TTS_VOICE=vi-VN-Chirp3-HD-Aoede
```

The previous `vi-VN-Neural2-A` remains the default when unset.
Explicit supported voice selections continue to work. Chirp HD uses the plain
text synthesis path and speaking rate, without the older effects, pitch, or
sample-rate overrides. See [official voice list](https://docs.cloud.google.com/text-to-speech/docs/list-voices-and-types)
and [Chirp HD controls](https://docs.cloud.google.com/text-to-speech/docs/chirp3-hd).
Google's [free allowances](https://cloud.google.com/text-to-speech/pricing)
are not hard spending limits; use billing alerts and monitor usage.

No claim is made about measured voice quality or actual provider availability:
these require a real local listening test with credentials/configuration.

## Mock tests (no real provider calls)

From `server/`:

```sh
node --test test/vieneuTTS.test.js
```
