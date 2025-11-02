// server/src/index.js
import express from 'express';
import fetch from 'node-fetch';
import cors from 'cors';
import dotenv from 'dotenv';
import { v4 as uuidv4 } from 'uuid';
dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';
const REQUEST_TIMEOUT_MS = Number(process.env.REQUEST_TIMEOUT_MS || 12000);

// default context shape
function defaultContext() {
  return { product: null, issue: null, urgency: null, ticketId: null, state: 'greeting' };
}

function makeTicketId() {
  return `T-${Math.floor(1000 + Math.random() * 9000)}`;
}

app.post('/api/chat/session', (req, res) => {
  return res.json({ sessionId: uuidv4() });
});

app.post('/api/chat/message', async (req, res) => {
    // normalize inputs
    const { sessionId, message } = req.body || {};
    let context = req.body?.context;

    if (!sessionId || typeof message !== 'string') {
        return res.status(400).json({ error: 'missing sessionId or message' });
    }

    // coerce context into an object if it's a JSON string or empty
    if (!context || typeof context === 'string') {
        try {
            // try parse if it's a JSON string
            context = context ? JSON.parse(context) : defaultContext();
        } catch (e) {
            // fallback to default context object
            context = defaultContext();
        }
    }

    // guardrail for message size
    if (message.trim().length === 0 || message.length > 4000) {
        return res.status(400).json({ error: 'invalid message length' });
    }

    const start = Date.now();

    // stronger system prompt: ask for machine-parseable JSON at the end
    const systemPrompt = `You are a concise support assistant. Collect exactly these fields: issue, urgency (low|medium|high).
Reply with a friendly assistant message, followed by a JSON object on its own line containing these fields and a "state" ('greeting'|'collecting'|'confirming'|'complete') and "ticketId" (null until complete).
Strictly do not include extra text after the JSON.`;

    const messages = [
        { role: 'system', content: systemPrompt },
        { role: 'system', content: `CurrentContext: ${JSON.stringify(context)}` },
        { role: 'user', content: message },
    ];

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const resp = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            signal: controller.signal,
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${OPENAI_API_KEY}`
            },
            body: JSON.stringify({
                model: MODEL,
                messages,
                max_tokens: 400,
                temperature: 0.0 // deterministic
            })
        });

        clearTimeout(timeout);

        // check HTTP status
        if (!resp.ok) {
            const bodyText = await resp.text();
            console.error('OpenAI HTTP error', resp.status, bodyText);
            return res.status(502).json({ error: 'Upstream LLM error', upstreamStatus: resp.status });
        }

        const llmJson = await resp.json();
    const replyText = llmJson?.choices?.[0]?.message?.content ?? '';
    const fullReply = (replyText || '').trim();

    // try to extract JSON object at end of reply
    const jsonMatch = fullReply.match(/(\{[\s\S]*\})\s*$/);
    let updatedContext = { ...context };
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[1]);
        updatedContext = { ...updatedContext, ...parsed };
      } catch (e) {
        console.warn('Failed to parse model JSON block:', e.message);
      }
    } else {
      console.warn('No JSON block found in assistant reply; replyText:', fullReply.slice(0, 200));
    }

    // remove the JSON block from the visible assistant reply
    const visibleReply = jsonMatch ? fullReply.replace(jsonMatch[0], '').trim() : fullReply;

    // if visibleReply is empty (model only returned JSON), provide a short fallback
    const assistantText = visibleReply.length > 0 ? visibleReply : '...' ;

    // ticket generation on confirmation + user just said yes
    if (updatedContext.state === 'confirming' && /^(yes|y|confirm|submit)$/i.test(message.trim())) {
      updatedContext.ticketId = makeTicketId();
      updatedContext.state = 'complete';
    }

    const latencyMs = Date.now() - start;
    return res.json({ reply: assistantText, context: updatedContext, latencyMs });
  } catch (err) {
        clearTimeout(timeout);
        const isAbort = err.name === 'AbortError';
        console.error('LLM call error:', err && err.message ? err.message : err);
        return res.status(502).json({ error: isAbort ? 'Upstream LLM timeout' : 'Upstream error', retryAfterMs: 800 });
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server listening on ${PORT}`));
