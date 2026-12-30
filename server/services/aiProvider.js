'use strict';

// The public Gemini service is retained as a compatibility facade.
const META_ENDPOINT = 'https://api.meta.ai/v1/chat/completions';
const string = { type: 'string' };
const array = items => ({ type: 'array', items });
const object = properties => ({
    type: 'object', properties, required: Object.keys(properties), additionalProperties: false
});
const word = object({ word: string, definition: string, example: string });
const schemas = {
    quiz: object({ summary: array(string), questions: array(object({
        question: string, options: array(string), answer: string, explanation: string
    })) }),
    lecture: object({ title: string, sections: array(object({ title: string, content: string })) }),
    words: object({ words: array(word) }),
    word,
    flashcards: object({ flashcards: array(object({
        front: string, back: string, hint: string, tags: array(string)
    })) })
};
const tasks = {
    quiz: { complex: true, tokens: 16384 },
    lecture: { tokens: 16384 },
    words: { tokens: 4096 },
    word: { tokens: 1024 },
    flashcards: { tokens: 16384 },
    mentor: { tokens: 4096 }
};

function config(env = process.env) {
    const provider = (env.AI_PROVIDER || (env.META_API_KEY ? 'meta' : 'gemini')).trim().toLowerCase();
    const fallback = (env.AI_FALLBACK_PROVIDER || '').trim().toLowerCase();
    if (!['meta', 'gemini'].includes(provider)) throw new Error('AI_PROVIDER phải là meta hoặc gemini.');
    if (fallback && !['meta', 'gemini'].includes(fallback)) throw new Error('AI_FALLBACK_PROVIDER phải là meta hoặc gemini.');
    return {
        provider,
        fallback: fallback !== provider ? fallback : '',
        models: {
            meta: env.META_MODEL || 'muse-ember-1.1',
            metaComplex: env.META_COMPLEX_MODEL || 'muse-spark-1.3',
            // Lecture conversion is usually extractive; reserve the more expensive
            // reasoning model for quiz generation unless explicitly overridden.
            metaLecture: env.META_LECTURE_MODEL || env.META_MODEL || 'muse-ember-1.1',
            gemini: env.GEMINI_MODEL || 'gemini-2.5-flash-lite'
        },
        keys: { meta: env.META_API_KEY || env.MODEL_API_KEY, gemini: env.GEMINI_API_KEY },
        lectureReasoning: env.META_LECTURE_REASONING_EFFORT === 'low' ? 'low' : 'minimal',
        timeout: Math.max(1000, Math.min(120000, Number(env.AI_REQUEST_TIMEOUT_MS) || 45000))
    };
}

class ProviderError extends Error {
    constructor(provider, status, reason) {
        super(`${provider} AI: ${reason}${status ? ' (HTTP ' + status + ')' : ''}`);
        this.status = status;
        this.provider = provider;
    }
}

function promptText(input) {
    if (typeof input === 'string') return input;
    return (input?.contents || []).flatMap(c => c.parts || []).map(p => p.text || '').join('\n');
}

async function requestMeta({ key, model, task, input, timeout, fetchImpl, lectureReasoning }) {
    const text = promptText(input);
    const body = {
        model,
        messages: [{ role: 'user', content: text }],
        reasoning_effort: task === 'lecture' ? lectureReasoning : tasks[task].complex ? 'low' : 'minimal',
        max_completion_tokens: tasks[task].tokens,
        store: false
    };
    if (schemas[task]) {
        body.response_format = {
            type: 'json_schema',
            json_schema: { name: 'uniquizz_' + task, schema: schemas[task], strict: true }
        };
    }
    let response;
    const signal = AbortSignal.timeout(timeout);
    try {
        response = await fetchImpl(META_ENDPOINT, {
            method: 'POST',
            headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
            signal
        });
    } catch {
        throw new ProviderError('meta', signal.aborted ? 504 : 0, 'Không kết nối được hoặc hết thời gian chờ');
    }
    if (!response.ok) {
        // Do not disclose upstream bodies, credentials, prompts or learner documents.
        throw new ProviderError('meta', response.status, 'Yêu cầu thất bại');
    }
    let data;
    try { data = await response.json(); } catch {
        throw new ProviderError('meta', signal.aborted ? 504 : 502, 'Phản hồi không hợp lệ');
    }
    const choice = data.choices?.[0];
    const content = choice?.message?.content;
    if (choice?.finish_reason !== 'stop' || choice?.message?.refusal || typeof content !== 'string' || !content.trim()) {
        throw new ProviderError('meta', 502, 'Phản hồi trống, bị chặn hoặc chưa hoàn chỉnh');
    }
    if (schemas[task]) {
        try { JSON.parse(content); } catch {
            throw new ProviderError('meta', 502, 'Phản hồi JSON không hợp lệ');
        }
    }
    return { response: { text: () => content }, model, provider: 'meta' };
}

function createAIProvider({ env = process.env, fetchImpl = global.fetch, geminiFactory, sleep = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
    const cfg = config(env);
    function modelFor(provider, task) {
        return provider === 'meta'
            ? (task === 'lecture' ? cfg.models.metaLecture : tasks[task].complex ? cfg.models.metaComplex : cfg.models.meta)
            : cfg.models.gemini;
    }
    function statusOf(error) {
        return error?.status || error?.statusCode || Number(String(error?.message || '').match(/\b(4\d\d|5\d\d)\b/)?.[1]) || 0;
    }
    const canRetry = status => status === 429 || status === 408 || status >= 500 || status === 0;
    const canFallback = status => canRetry(status) || [401, 403, 404].includes(status);
    async function generate(task, input, { deadline = Date.now() + 100000 } = {}) {
        if (!tasks[task]) throw new Error('AI task không hợp lệ.');
        const providers = [cfg.provider, cfg.fallback].filter(Boolean);
        let previous;
        for (const provider of providers) {
            if (!cfg.keys[provider]) {
                previous = new ProviderError(provider, 401, 'Thiếu API key');
                continue;
            }
            const model = modelFor(provider, task);
            for (let attempt = 0; attempt < 2; attempt++) {
                const remaining = deadline - Date.now();
                if (remaining <= 0) throw new ProviderError(provider, 504, 'Hết thời gian chờ');
                const timeout = Math.min(cfg.timeout, remaining);
                try {
                    if (provider === 'meta') return await requestMeta({ key: cfg.keys.meta, model, task, input, timeout, fetchImpl, lectureReasoning: cfg.lectureReasoning });
                    const client = geminiFactory(cfg.keys.gemini).getGenerativeModel({ model });
                    const request = schemas[task] && typeof input === 'string' ? {
                        contents: [{ role: 'user', parts: [{ text: input }] }],
                        generationConfig: { responseMimeType: 'application/json' }
                    } : input;
                    const result = await client.generateContent(request, { timeout });
                    const response = await result.response;
                    const content = await response.text();
                    if (!content?.trim()) throw new ProviderError('gemini', 502, 'Phản hồi trống');
                    return { response: { text: () => content }, model, provider };
                } catch (error) {
                    const status = ['AbortError', 'TimeoutError'].includes(error.name) ? 504 : statusOf(error);
                    previous = error instanceof ProviderError ? error : new ProviderError(provider, status, 'Yêu cầu thất bại');
                    // Avoid retry storms: a quota failure immediately uses the explicitly configured fallback.
                    if (attempt === 0 && status !== 504 && Date.now() + 1000 < deadline && canRetry(status) && !(status === 429 && cfg.fallback && cfg.keys[cfg.fallback])) {
                        await sleep(1000);
                        continue;
                    }
                    if (!canFallback(status)) throw previous;
                    break;
                }
            }
        }
        throw previous || new ProviderError(cfg.provider, 401, 'Thiếu API key');
    }
    return { config: cfg, generate, modelFor };
}

module.exports = { createAIProvider, schemas, config, META_ENDPOINT };
