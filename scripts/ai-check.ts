// the same check as the check-ai-chain task, with the local keys; prints results, never a key
import { checkAiChain } from "@/modules/agent/server/check-ai-chain";

const lines = await checkAiChain();
for (const line of lines) {
  const detail = line.detail ? ` (${line.detail})` : "";
  console.log(`${line.result.padEnd(7)} ${line.provider.padEnd(10)} ${line.modelId}  [${line.roles.join(", ")}]${detail}`);
  if (line.result === "missing") console.log(`        ${line.keyName} is not set`);
}
