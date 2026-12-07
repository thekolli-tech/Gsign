import { Logger } from '@nestjs/common';
import OpenAI from 'openai';
import { AiToolContext, AiToolDefinition, executeGsignTool } from './ai-tools';
import { ProcessedAiAttachment } from './ai-attachments';
import { SandboxChartOutput } from './ai-sandbox';
import { WebSearchResultItem } from './ai-web-search';

export type AiProviderName = 'openai' | 'gemini';

export interface ProviderMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ProviderUsage {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
}

export interface ProviderRunResult {
  reply: string;
  provider: AiProviderName;
  model: string;
  usage?: ProviderUsage;
  action?: {
    type:
      | 'create_draft'
      | 'preview_agreement'
      | 'query_agreements'
      | 'ask_clarification'
      | 'confirmation_required'
      | 'general';
    payload?: any;
  };
  toolsUsed?: string[];
  charts?: SandboxChartOutput[];
  citations?: WebSearchResultItem[];
}

export class AiProviderUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AiProviderUnavailableError';
  }
}

export interface StreamCallbacks {
  onDelta: (chunk: string) => void;
  onToolStatus?: (toolName: string, status: 'running' | 'done') => void;
}

export class AiProviderOrchestrator {
  private readonly logger = new Logger(AiProviderOrchestrator.name);
  private cachedOpenAiClient: { key: string; client: OpenAI } | null = null;

  constructor(private readonly customOpenAiClient?: OpenAI) {}

  private getOpenAiClient(apiKey: string): OpenAI {
    if (this.customOpenAiClient) return this.customOpenAiClient;
    if (this.cachedOpenAiClient && this.cachedOpenAiClient.key === apiKey) {
      return this.cachedOpenAiClient.client;
    }
    const client = new OpenAI({
      apiKey,
      timeout: Number(process.env.AI_REQUEST_TIMEOUT_MS || 45000),
      maxRetries: 2,
    });
    this.cachedOpenAiClient = { key: apiKey, client };
    return client;
  }

  getConfiguredModel(): string {
    return (process.env.OPENAI_MODEL || 'gpt-4.1-mini').trim();
  }

  getConfiguredGeminiModel(): string {
    return (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
  }

  hasOpenAiCredentials(): boolean {
    return Boolean((process.env.OPENAI_API_KEY || '').trim() || this.customOpenAiClient);
  }

  hasGeminiCredentials(): boolean {
    return Boolean((process.env.GEMINI_API_KEY || '').trim());
  }

  hasAnyCredentials(): boolean {
    return this.hasOpenAiCredentials() || this.hasGeminiCredentials();
  }

  async generateResponse(params: {
    systemPrompt: string;
    history: ProviderMessage[];
    userMessage: string;
    attachments?: ProcessedAiAttachment[];
    tools: AiToolDefinition[];
    toolContext: AiToolContext;
    streamCallbacks?: StreamCallbacks;
  }): Promise<ProviderRunResult> {
    const openAiKey = (process.env.OPENAI_API_KEY || '').trim();
    const geminiKey = (process.env.GEMINI_API_KEY || '').trim();

    if (!openAiKey && !this.customOpenAiClient && !geminiKey) {
      throw new AiProviderUnavailableError(
        'No AI provider key is configured on the backend (set OPENAI_API_KEY and/or GEMINI_API_KEY).',
      );
    }

    if (openAiKey || this.customOpenAiClient) {
      try {
        return await this.runOpenAiResponses(
          openAiKey || 'mock-key',
          params.systemPrompt,
          params.history,
          params.userMessage,
          params.attachments || [],
          params.tools,
          params.toolContext,
          params.streamCallbacks,
        );
      } catch (openAiErr: any) {
        if (!geminiKey) {
          throw openAiErr;
        }
        this.logger.warn(
          `OpenAI unavailable (${openAiErr?.message || 'error'}); falling back to Gemini.`,
        );
      }
    }

    return this.runGeminiGenerateContent(
      geminiKey,
      params.systemPrompt,
      params.history,
      params.userMessage,
      params.attachments || [],
      params.tools,
      params.toolContext,
      params.streamCallbacks,
    );
  }

  private buildUserContentParts(
    userMessage: string,
    attachments: ProcessedAiAttachment[],
  ): string | any[] {
    if (!attachments || attachments.length === 0) {
      return userMessage;
    }

    const parts: any[] = [{ type: 'input_text', text: userMessage }];

    for (const att of attachments.slice(0, 3)) {
      if (att.kind === 'image' && att.dataUrl) {
        parts.push({
          type: 'input_image',
          image_url: att.dataUrl,
        });
      } else if (att.kind === 'pdf' && att.dataUrl) {
        parts.push({
          type: 'input_file',
          filename: att.fileName,
          file_data: att.dataUrl,
        });
      } else if (att.kind === 'text' && att.extractedText) {
        parts.push({
          type: 'input_text',
          text: `\n[Attached Document: ${att.fileName}]\n${att.extractedText}`,
        });
      }
    }

    return parts;
  }

  private async runOpenAiResponses(
    apiKey: string,
    systemPrompt: string,
    history: ProviderMessage[],
    userMessage: string,
    attachments: ProcessedAiAttachment[],
    tools: AiToolDefinition[],
    toolContext: AiToolContext,
    streamCallbacks?: StreamCallbacks,
  ): Promise<ProviderRunResult> {
    const model = this.getConfiguredModel();
    const maxOutputTokens = Number(process.env.OPENAI_MAX_OUTPUT_TOKENS || 4096);
    const client = this.getOpenAiClient(apiKey);

    const openAiTools: any[] = tools.map((t) => ({
      type: 'function' as const,
      name: t.name,
      description: t.description,
      parameters: t.parameters,
      strict: false,
    }));
    if (process.env.ENABLE_OPENAI_WEB_SEARCH === 'true') {
      openAiTools.push({ type: 'web_search' });
    }

    const inputItems: any[] = history.map((h) => ({
      role: h.role,
      content: h.content,
    }));

    const userContent = this.buildUserContentParts(userMessage, attachments);
    inputItems.push({ role: 'user', content: userContent });

    const toolsUsed: string[] = [];
    const collectedCharts: SandboxChartOutput[] = [];
    const collectedCitations: WebSearchResultItem[] = [];
    const seenCitationUrls = new Set<string>();
    let lastActionHint: ProviderRunResult['action'] | undefined;
    const totalUsage: ProviderUsage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };

    const pushCitations = (items: WebSearchResultItem[] | undefined) => {
      if (!Array.isArray(items)) return;
      for (const item of items) {
        if (!item?.url || seenCitationUrls.has(item.url)) continue;
        seenCitationUrls.add(item.url);
        collectedCitations.push({
          title: item.title || item.url,
          url: item.url,
          snippet: item.snippet || '',
        });
      }
    };

    const collectToolArtifacts = (toolName: string, execRes: any) => {
      if (toolName === 'run_python_analysis' && Array.isArray(execRes?.data?.charts)) {
        for (const ch of execRes.data.charts) {
          if (ch?.dataUrl) collectedCharts.push(ch);
        }
      }
      if (toolName === 'web_search' && Array.isArray(execRes?.data?.results)) {
        pushCitations(execRes.data.results);
      }
    };

    try {
      for (let round = 0; round < 5; round++) {
        if (streamCallbacks && round === 0) {
          const streamResult = await this.executeOpenAiStreamPass(
            client,
            model,
            systemPrompt,
            inputItems,
            openAiTools,
            maxOutputTokens,
            streamCallbacks,
          );
          if (streamResult.usage) {
            totalUsage.inputTokens = (totalUsage.inputTokens || 0) + (streamResult.usage.inputTokens || 0);
            totalUsage.outputTokens = (totalUsage.outputTokens || 0) + (streamResult.usage.outputTokens || 0);
            totalUsage.totalTokens = (totalUsage.totalTokens || 0) + (streamResult.usage.totalTokens || 0);
          }

          if (streamResult.functionCalls.length === 0 && streamResult.text.trim()) {
            this.logger.log(`OpenAI stream completed (${model}, tokens=${totalUsage.totalTokens || 0})`);
            return {
              reply: streamResult.text.trim(),
              provider: 'openai',
              model,
              usage: totalUsage,
              action: lastActionHint || { type: 'general' },
              toolsUsed,
              charts: collectedCharts.length > 0 ? collectedCharts : undefined,
              citations: collectedCitations.length > 0 ? collectedCitations : undefined,
            };
          }

          if (streamResult.functionCalls.length > 0) {
            for (const fc of streamResult.functionCalls) {
              inputItems.push(fc.rawItem);
              streamCallbacks.onToolStatus?.(fc.name, 'running');
              const parsedArgs = this.safeJsonParse(fc.arguments);
              const execRes = await executeGsignTool(fc.name, parsedArgs, toolContext);
              toolsUsed.push(fc.name);
              collectToolArtifacts(fc.name, execRes);
              if (execRes.actionHint) lastActionHint = execRes.actionHint;
              streamCallbacks.onToolStatus?.(fc.name, 'done');
              inputItems.push({
                type: 'function_call_output',
                call_id: fc.callId,
                output: JSON.stringify(execRes),
              });
            }
            continue;
          }
        }

        const response: any = await client.responses.create({
          model,
          instructions: systemPrompt,
          input: inputItems,
          tools: openAiTools,
          store: false,
          temperature: 0.5,
          max_output_tokens: maxOutputTokens,
        });

        if (response?.usage) {
          totalUsage.inputTokens = (totalUsage.inputTokens || 0) + (response.usage.input_tokens || 0);
          totalUsage.outputTokens = (totalUsage.outputTokens || 0) + (response.usage.output_tokens || 0);
          totalUsage.totalTokens = (totalUsage.totalTokens || 0) + (response.usage.total_tokens || 0);
        }

        const outputItems: any[] = Array.isArray(response?.output) ? response.output : [];
        const functionCalls = outputItems.filter((item) => item?.type === 'function_call');

        if (functionCalls.length > 0) {
          for (const fc of functionCalls) {
            inputItems.push(fc);
            streamCallbacks?.onToolStatus?.(fc.name, 'running');
            const parsedArgs = this.safeJsonParse(fc.arguments);
            const execRes = await executeGsignTool(fc.name, parsedArgs, toolContext);
            toolsUsed.push(fc.name);
            collectToolArtifacts(fc.name, execRes);
            if (execRes.actionHint) lastActionHint = execRes.actionHint;
            streamCallbacks?.onToolStatus?.(fc.name, 'done');
            inputItems.push({
              type: 'function_call_output',
              call_id: fc.call_id,
              output: JSON.stringify(execRes),
            });
          }
          continue;
        }

        pushCitations(this.extractOpenAiCitations(response));

        const text = this.extractOpenAiOutputText(response);
        if (!text) {
          throw new AiProviderUnavailableError(`OpenAI (${model}) returned an empty response.`);
        }

        if (streamCallbacks) {
          streamCallbacks.onDelta(text);
        }

        this.logger.log(`OpenAI Responses completed (${model}, tokens=${totalUsage.totalTokens || 0})`);
        return {
          reply: text,
          provider: 'openai',
          model,
          usage: totalUsage,
          action: lastActionHint || { type: 'general' },
          toolsUsed,
          charts: collectedCharts.length > 0 ? collectedCharts : undefined,
          citations: collectedCitations.length > 0 ? collectedCitations : undefined,
        };
      }

      throw new AiProviderUnavailableError(
        `OpenAI (${model}) exceeded maximum tool-calling rounds without a final response.`,
      );
    } catch (err: any) {
      if (err instanceof AiProviderUnavailableError) throw err;
      const status = err?.status;
      this.logger.warn(
        `OpenAI Responses API error (${model}, ${status ? `HTTP ${status}` : 'network/timeout'}): ${err?.message || 'error'}`,
      );
      if (status === 401 || status === 403) {
        throw new AiProviderUnavailableError(
          `OpenAI authentication failed (HTTP ${status}): verify OPENAI_API_KEY and access to model "${model}".`,
        );
      }
      if (status === 429) {
        throw new AiProviderUnavailableError(
          `OpenAI rate limit or quota exceeded (HTTP 429) for model "${model}". Please try again shortly.`,
        );
      }
      throw new AiProviderUnavailableError(
        `OpenAI service is temporarily unavailable (${err?.message || 'network/timeout'}). Please retry.`,
      );
    }
  }

  private async executeOpenAiStreamPass(
    client: OpenAI,
    model: string,
    systemPrompt: string,
    inputItems: any[],
    openAiTools: any[],
    maxOutputTokens: number,
    streamCallbacks: StreamCallbacks,
  ): Promise<{
    text: string;
    usage?: ProviderUsage;
    functionCalls: Array<{ callId: string; name: string; arguments: string; rawItem: any }>;
  }> {
    const stream: any = await client.responses.create({
      model,
      instructions: systemPrompt,
      input: inputItems,
      tools: openAiTools,
      store: false,
      stream: true,
      temperature: 0.5,
      max_output_tokens: maxOutputTokens,
    });

    let text = '';
    let usage: ProviderUsage | undefined;
    const functionCalls: Array<{ callId: string; name: string; arguments: string; rawItem: any }> = [];

    for await (const event of stream) {
      if (event?.type === 'response.output_text.delta' && typeof event.delta === 'string') {
        text += event.delta;
        streamCallbacks.onDelta(event.delta);
      } else if (
        event?.type === 'response.output_item.done' &&
        event.item?.type === 'function_call'
      ) {
        functionCalls.push({
          callId: event.item.call_id,
          name: event.item.name,
          arguments: event.item.arguments || '{}',
          rawItem: event.item,
        });
      } else if (event?.type === 'response.completed' && event.response?.usage) {
        usage = {
          inputTokens: event.response.usage.input_tokens || 0,
          outputTokens: event.response.usage.output_tokens || 0,
          totalTokens: event.response.usage.total_tokens || 0,
        };
      }
    }

    return { text, usage, functionCalls };
  }

  private extractOpenAiOutputText(response: any): string {
    if (typeof response?.output_text === 'string' && response.output_text.trim()) {
      return response.output_text.trim();
    }
    const outputItems: any[] = Array.isArray(response?.output) ? response.output : [];
    const chunks: string[] = [];
    for (const item of outputItems) {
      if (item?.type === 'message' && Array.isArray(item.content)) {
        for (const c of item.content) {
          if (c?.type === 'output_text' && typeof c.text === 'string') {
            chunks.push(c.text);
          }
        }
      }
    }
    return chunks.join('\n').trim();
  }

  private extractOpenAiCitations(response: any): WebSearchResultItem[] {
    const out: WebSearchResultItem[] = [];
    const outputItems: any[] = Array.isArray(response?.output) ? response.output : [];
    for (const item of outputItems) {
      if (item?.type === 'message' && Array.isArray(item.content)) {
        for (const c of item.content) {
          if (Array.isArray(c?.annotations)) {
            for (const ann of c.annotations) {
              if (ann?.type === 'url_citation' && typeof ann.url === 'string') {
                out.push({
                  title: ann.title || ann.url,
                  url: ann.url,
                  snippet: '',
                });
              }
            }
          }
        }
      }
    }
    return out;
  }

  private safeJsonParse(raw: any): any {
    if (typeof raw !== 'string') return raw || {};
    try {
      return JSON.parse(raw);
    } catch {
      return {};
    }
  }

  private async runGeminiGenerateContent(
    apiKey: string,
    systemPrompt: string,
    history: ProviderMessage[],
    userMessage: string,
    attachments: ProcessedAiAttachment[],
    tools: AiToolDefinition[],
    toolContext: AiToolContext,
    streamCallbacks?: StreamCallbacks,
  ): Promise<ProviderRunResult> {
    const model = this.getConfiguredGeminiModel();
    const maxOutputTokens = Number(process.env.GEMINI_MAX_OUTPUT_TOKENS || 4096);

    const contents: any[] = history.map((h) => ({
      role: h.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: h.content }],
    }));

    const userParts: any[] = [{ text: userMessage }];
    for (const att of attachments.slice(0, 3)) {
      if ((att.kind === 'image' || att.kind === 'pdf') && att.dataUrl) {
        const commaIdx = att.dataUrl.indexOf(',');
        const b64 = commaIdx !== -1 ? att.dataUrl.slice(commaIdx + 1) : '';
        if (b64) {
          userParts.push({
            inlineData: {
              mimeType: att.mimeType || (att.kind === 'pdf' ? 'application/pdf' : 'image/png'),
              data: b64,
            },
          });
        }
      } else if (att.kind === 'text' && att.extractedText) {
        userParts.push({
          text: `\n[Attached Document: ${att.fileName}]\n${att.extractedText}`,
        });
      }
    }
    contents.push({ role: 'user', parts: userParts });

    const functionDeclarations = tools.map((t) => ({
      name: t.name,
      description: t.description,
      parameters: {
        type: 'object',
        properties: t.parameters?.properties || {},
        ...(Array.isArray(t.parameters?.required) && t.parameters.required.length > 0
          ? { required: t.parameters.required }
          : {}),
      },
    }));

    const toolsUsed: string[] = [];
    const collectedCharts: SandboxChartOutput[] = [];
    const collectedCitations: WebSearchResultItem[] = [];
    const seenCitationUrls = new Set<string>();
    let lastActionHint: ProviderRunResult['action'] | undefined;
    const totalUsage: ProviderUsage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };

    const pushCitations = (items: WebSearchResultItem[] | undefined) => {
      if (!Array.isArray(items)) return;
      for (const item of items) {
        if (!item?.url || seenCitationUrls.has(item.url)) continue;
        seenCitationUrls.add(item.url);
        collectedCitations.push({
          title: item.title || item.url,
          url: item.url,
          snippet: item.snippet || '',
        });
      }
    };

    try {
      for (let round = 0; round < 5; round++) {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(Number(process.env.AI_REQUEST_TIMEOUT_MS || 45000)),
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents,
              ...(functionDeclarations.length > 0 ? { tools: [{ functionDeclarations }] } : {}),
              generationConfig: {
                temperature: 0.5,
                maxOutputTokens,
              },
            }),
          },
        );

        const data: any = await res.json().catch(() => ({}));
        if (!res.ok) {
          const errMsg = data?.error?.message || `HTTP ${res.status}`;
          throw new AiProviderUnavailableError(`Gemini (${model}) error: ${errMsg}`);
        }

        if (data?.usageMetadata) {
          totalUsage.inputTokens = (totalUsage.inputTokens || 0) + (data.usageMetadata.promptTokenCount || 0);
          totalUsage.outputTokens = (totalUsage.outputTokens || 0) + (data.usageMetadata.candidatesTokenCount || 0);
          totalUsage.totalTokens = (totalUsage.totalTokens || 0) + (data.usageMetadata.totalTokenCount || 0);
        }

        const candidate = data?.candidates?.[0];
        const parts: any[] = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
        const fnCalls = parts.filter((p) => p?.functionCall);

        if (fnCalls.length > 0) {
          contents.push({ role: 'model', parts });
          const responseParts: any[] = [];
          for (const part of fnCalls) {
            const fc = part.functionCall;
            streamCallbacks?.onToolStatus?.(fc.name, 'running');
            const execRes = await executeGsignTool(fc.name, fc.args || {}, toolContext);
            toolsUsed.push(fc.name);
            if (fc.name === 'run_python_analysis' && Array.isArray(execRes?.data?.charts)) {
              for (const ch of execRes.data.charts) {
                if (ch?.dataUrl) collectedCharts.push(ch);
              }
            }
            if (fc.name === 'web_search' && Array.isArray(execRes?.data?.results)) {
              pushCitations(execRes.data.results);
            }
            if (execRes.actionHint) lastActionHint = execRes.actionHint;
            streamCallbacks?.onToolStatus?.(fc.name, 'done');
            responseParts.push({
              functionResponse: {
                name: fc.name,
                response: execRes,
              },
            });
          }
          contents.push({ role: 'user', parts: responseParts });
          continue;
        }

        const text = parts
          .map((p) => (typeof p?.text === 'string' ? p.text : ''))
          .join('')
          .trim();
        if (!text) {
          throw new AiProviderUnavailableError(`Gemini (${model}) returned an empty response.`);
        }

        if (streamCallbacks) {
          streamCallbacks.onDelta(text);
        }

        this.logger.log(`Gemini completed (${model}, tokens=${totalUsage.totalTokens || 0})`);
        return {
          reply: text,
          provider: 'gemini',
          model,
          usage: totalUsage,
          action: lastActionHint || { type: 'general' },
          toolsUsed,
          charts: collectedCharts.length > 0 ? collectedCharts : undefined,
          citations: collectedCitations.length > 0 ? collectedCitations : undefined,
        };
      }

      throw new AiProviderUnavailableError(
        `Gemini (${model}) exceeded maximum tool-calling rounds without a final response.`,
      );
    } catch (err: any) {
      if (err instanceof AiProviderUnavailableError) throw err;
      throw new AiProviderUnavailableError(
        `Gemini service is temporarily unavailable (${err?.message || 'network/timeout'}).`,
      );
    }
  }
}
