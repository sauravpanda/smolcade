// Runs an attempt through the Anthropic API, which bills every token.
import Anthropic from "@anthropic-ai/sdk";
import { Attempt, SETTINGS } from "./agent.mjs";

export const connect = (options) => new Anthropic({ maxRetries: 6, ...options });

/**
 * Runs and scores one attempt. Errors of the API or the rig are thrown, so
 * that the attempt is run again and never counts as a failed game.
 */
export async function attempt({ client, ...options }) {
  const a = new Attempt(options);
  let ending;
  while (!ending) {
    const reply = await client.messages.stream({ // long replies must be streamed
      model: SETTINGS.model,
      max_tokens: SETTINGS.maxReply,
      output_config: { effort: SETTINGS.effort },
      cache_control: { type: "ephemeral" },
      system: a.system,
      tools: a.tools,
      messages: a.messages,
    }).finalMessage();
    a.messages.push({ role: "assistant", content: reply.content });
    ending = a.reply(reply.model, reply.stop_reason, reply.usage);
    if (ending) break;
    const results = [];
    for (const { type, id, name, input } of reply.content) {
      if (type !== "tool_use") continue;
      const { ok, output } = await a.tool(name, input);
      results.push({ type: "tool_result", tool_use_id: id, content: output, is_error: !ok });
    }
    a.messages.push({ role: "user", content: results });
    ending = a.limit();
  }
  return a.finish(ending);
}
