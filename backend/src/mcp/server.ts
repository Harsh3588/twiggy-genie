import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { AuthenticatedUser } from '../middleware/auth';
import { formatToolError, TWIGGY_MCP_TOOLS } from './tools';

/**
 * Creates a scoped MCP server instance bound to a single authenticated user.
 * Registers exactly the 8 mandatory Twiggy Genie tools with typed input/output schemas.
 */
export function createTwiggyMcpServer(user: AuthenticatedUser): McpServer {
  const server = new McpServer({
    name: 'twiggy-genie',
    version: '1.0.0',
  });

  for (const tool of TWIGGY_MCP_TOOLS) {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: tool.inputShape,
        outputSchema: tool.outputShape,
      },
      async (args: Record<string, unknown>) => {
        try {
          const result = await tool.execute(user, args);
          return {
            content: [
              {
                type: 'text' as const,
                text: JSON.stringify(result, null, 2),
              },
            ],
            structuredContent: result,
          };
        } catch (err) {
          const formatted = formatToolError(err);
          return {
            isError: true,
            content: [
              {
                type: 'text' as const,
                text: JSON.stringify({ error: formatted }, null, 2),
              },
            ],
          };
        }
      }
    );
  }

  return server;
}
