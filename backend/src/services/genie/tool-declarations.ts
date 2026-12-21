import { Type, type FunctionDeclaration, type Schema } from '@google/genai';
import { z } from 'zod';
import { TWIGGY_MCP_TOOLS } from '../../mcp/tools';

function zodToGeminiSchema(zodType: z.ZodTypeAny): Schema {
  // Unwrap optional/default/nullable wrappers.
  if (zodType instanceof z.ZodOptional || zodType instanceof z.ZodDefault) {
    return zodToGeminiSchema(zodType._def.innerType);
  }
  if (zodType instanceof z.ZodNullable) {
    const inner = zodToGeminiSchema(zodType._def.innerType);
    return { ...inner, nullable: true };
  }
  if (zodType instanceof z.ZodString) {
    return { type: Type.STRING, description: zodType.description };
  }
  if (zodType instanceof z.ZodNumber) {
    const isInt = zodType._def.checks?.some((c: { kind: string }) => c.kind === 'int');
    return {
      type: isInt ? Type.INTEGER : Type.NUMBER,
      description: zodType.description,
    };
  }
  if (zodType instanceof z.ZodBoolean) {
    return { type: Type.BOOLEAN, description: zodType.description };
  }
  if (zodType instanceof z.ZodEnum) {
    return {
      type: Type.STRING,
      enum: zodType._def.values as string[],
      description: zodType.description,
    };
  }
  if (zodType instanceof z.ZodArray) {
    return {
      type: Type.ARRAY,
      items: zodToGeminiSchema(zodType._def.type),
      description: zodType.description,
    };
  }
  if (zodType instanceof z.ZodObject) {
    const shape = zodType.shape;
    const properties: Record<string, Schema> = {};
    const required: string[] = [];
    for (const [key, field] of Object.entries(shape)) {
      const f = field as z.ZodTypeAny;
      properties[key] = zodToGeminiSchema(f);
      if (!(f instanceof z.ZodOptional) && !(f instanceof z.ZodDefault)) {
        required.push(key);
      }
    }
    return {
      type: Type.OBJECT,
      properties,
      ...(required.length > 0 ? { required } : {}),
      description: zodType.description,
    };
  }
  return { type: Type.STRING, description: zodType.description };
}

/**
 * Generates Gemini FunctionDeclarations directly from our canonical 8 MCP tool definitions.
 */
export function buildGeminiFunctionDeclarations(): FunctionDeclaration[] {
  return TWIGGY_MCP_TOOLS.map((tool) => {
    const properties: Record<string, Schema> = {};
    const required: string[] = [];
    for (const [key, field] of Object.entries(tool.inputShape)) {
      const f = field as z.ZodTypeAny;
      properties[key] = zodToGeminiSchema(f);
      if (!(f instanceof z.ZodOptional) && !(f instanceof z.ZodDefault)) {
        required.push(key);
      }
    }
    return {
      name: tool.name,
      description: tool.description,
      parameters: {
        type: Type.OBJECT,
        properties,
        ...(required.length > 0 ? { required } : {}),
      },
    };
  });
}
