import { draft, Problem } from "./workflow";

import { instructions, schema } from "./draft-schema";
function provider() {
  if (process.env.GEMINI_API_KEY)
    return {
      label: "Google Gemini",
      key: process.env.GEMINI_API_KEY,
      model: process.env.GEMINI_MODEL || "gemini-3.1-flash-lite",
      endpoint: "https://generativelanguage.googleapis.com/v1beta/models/",
    };

  const gateway =
    process.env.AI_GATEWAY_API_KEY ||
    (process.env.USE_AI_GATEWAY === "true"
      ? process.env.VERCEL_OIDC_TOKEN
      : undefined);
  if (process.env.OPENAI_API_KEY)
    return {
      key: process.env.OPENAI_API_KEY,
      label: "OpenAI",
      endpoint: "https://api.openai.com/v1/chat/completions",
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
    };
  if (gateway)
    return {
      key: gateway,
      label: "Vercel AI Gateway",
      endpoint: "https://ai-gateway.vercel.sh/v1/chat/completions",
      model: process.env.AI_GATEWAY_MODEL || "google/gemini-3.1-flash-lite",
    };
}
export const aiProvider = () => provider()?.label ?? null;
export async function extract(notes: string) {
  const config = provider();
  if (!config)
    throw new Problem(
      503,
      "AI_DISABLED",
      "AI drafting is unavailable. Enter your request manually.",
    );
  try {
    const google = config.label === "Google Gemini";
    const url = google
      ? config.endpoint + encodeURIComponent(config.model) + ":generateContent"
      : config.endpoint;
    const res = await fetch(url, {
      method: "POST",
      cache: "no-store",
      signal: AbortSignal.timeout(25000),
      headers: {
        ...(google
          ? { "x-goog-api-key": config.key }
          : { Authorization: "Bearer " + config.key }),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(
        google
          ? {
              systemInstruction: { parts: [{ text: instructions }] },
              contents: [{ role: "user", parts: [{ text: notes }] }],
              generationConfig: {
                responseMimeType: "application/json",
                responseJsonSchema: schema,
                maxOutputTokens: 2048,
              },
            }
          : {
              model: config.model,
              max_tokens: 1024,
              messages: [
                { role: "system", content: instructions },
                { role: "user", content: notes },
              ],
              response_format: {
                type: "json_schema",
                json_schema: { name: "request_draft", strict: true, schema },
              },
            },
      ),
    });
    if (!res.ok) {
      console.warn("Extraction provider returned HTTP", res.status);
      if (res.status === 429)
        throw new Problem(
          429,
          "AI_LIMIT",
          "AI is busy. Try again later or enter the details manually.",
        );
      throw Error();
    }
    const data = await res.json();
    const content = google
      ? data.candidates[0].content.parts
          .filter((p: { thought?: boolean }) => !p.thought)
          .map((p: { text: string }) => p.text)
          .join("")
      : data.choices[0].message.content;
    return draft.parse(JSON.parse(content));
  } catch (e) {
    if (e instanceof Problem) throw e;
    throw new Problem(
      502,
      "AI_ERROR",
      "Couldn’t generate a draft. Your notes are still here. Try again or fill in the details.",
    );
  }
}
