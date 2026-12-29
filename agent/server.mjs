import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  createVerifier, prepareInput, prepareOutput, verifyInput, verifyOutput,
} from './contracts.mjs';

const server = new McpServer({ name: 'verity', version: '0.3.0' });
const verifier = createVerifier();

function handler(run) {
  return input => {
    try {
      const result = run(input);
      return {
        structuredContent: result,
        content: [{ type: 'text', text: JSON.stringify(result) }],
      };
    } catch (error) {
      return { isError: true, content: [{ type: 'text', text: error.message }] };
    }
  };
}

server.registerTool('verity_prepare', {
  title: '准备验收条件',
  description: 'Supply a goal, sourced facts and field checks. Register requirements separately to expose coverage gaps. Omit unknown values and ask the returned questions. Confirm the ready contract before generation. A snapshot does not authorize actions.',
  inputSchema: prepareInput,
  outputSchema: prepareOutput,
}, handler(verifier.prepare));

server.registerTool('verity_verify', {
  title: '核验候选结果',
  description: 'Check a flat candidate against the same prepared contract. Recheck after edits. Unmapped requirements need review even when all checks pass. Without a requirements inventory, pass covers listed checks only.',
  inputSchema: verifyInput,
  outputSchema: verifyOutput,
}, handler(verifier.verify));

await server.connect(new StdioServerTransport());
