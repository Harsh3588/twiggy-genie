import type { AuthenticatedUser } from '../../middleware/auth';
import type { McpToolName } from '../../mcp/tools';

export interface ChatTurnMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ToolTraceEvent {
  id: string;
  tool: McpToolName;
  label: string;
  status: 'running' | 'completed' | 'error';
  durationMs?: number;
  summary?: string;
  errorCode?: string;
}

export interface StreamCallbacks {
  onToken: (delta: string) => void;
  onToolStart: (event: ToolTraceEvent) => void;
  onToolResult: (event: ToolTraceEvent, result?: Record<string, unknown>) => void;
}

export interface AgentRunResult {
  reply: string;
  toolTraces: ToolTraceEvent[];
  toolCallCount: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
  latencyMs: number;
  model: string;
  latestPreview: Record<string, unknown> | null;
  latestOrder: Record<string, unknown> | null;
  cartChanged: boolean;
}

export interface AIProvider {
  readonly name: string;
  readonly isConfigured: boolean;
  runTurn(params: {
    user: AuthenticatedUser;
    history: ChatTurnMessage[];
    userMessage: string;
    callbacks?: StreamCallbacks;
    maxToolRounds?: number;
  }): Promise<AgentRunResult>;
}
