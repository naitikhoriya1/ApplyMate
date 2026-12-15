/**
 * ApplyMate — Shared Server-Side OpenAI Chat Completions Client
 */

export interface OpenAIChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface OpenAIChatOptions {
  apiKey: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  responseFormat?: { type: "json_object" | "text" };
  messages: OpenAIChatMessage[];
  fetchFn?: typeof fetch;
  timeoutMs?: number;
}

export async function callOpenAIChatCompletion(
  options: OpenAIChatOptions
): Promise<{ content: string; model: string }> {
  const model =
    options.model ??
    (typeof process !== "undefined" ? process.env.OPENAI_MODEL : undefined) ??
    "gpt-4o-mini";
  const fetchImpl = options.fetchFn ?? fetch;

  const response = await fetchImpl("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${options.apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: options.temperature ?? 0.3,
      ...(options.maxTokens !== undefined ? { max_tokens: options.maxTokens } : {}),
      ...(options.responseFormat ? { response_format: options.responseFormat } : {}),
      messages: options.messages,
    }),
    signal: AbortSignal.timeout(options.timeoutMs ?? 20_000),
  });

  if (!response.ok) {
    const errBody = await response.text().catch(() => "");
    throw new Error(
      `OpenAI API error (${response.status}): ${errBody.slice(0, 200) || response.statusText}`
    );
  }

  const json = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = json.choices?.[0]?.message?.content?.trim() ?? "";
  if (!content) {
    throw new Error("OpenAI returned an empty answer.");
  }

  return { content, model };
}

