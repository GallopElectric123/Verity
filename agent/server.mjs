import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  createVerifier, prepareInput, prepareOutput, verifyInput, verifyOutput,
} from './contracts.mjs';

const server = new McpServer({ name: 'verity', version: '0.2.0' });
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
  description: 'Supply a goal, sourced facts and field checks. Omit unknown values and ask the returned questions. Bind the ready contract to the user-approved task before generation. A snapshot does not authorize actions.',
  inputSchema: prepareInput,
  outputSchema: prepareOutput,
}, handler(verifier.prepare));

server.registerTool('verity_verify', {
  title: '核验候选结果',
  description: 'Check the flat candidate against the same prepared contract. Correct failures and verify again. Route review items to a human. A pass applies only to the listed checks.',
  inputSchema: verifyInput,
  outputSchema: verifyOutput,
}, handler(verifier.verify));

await server.connect(new StdioServerTransport());
