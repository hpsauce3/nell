// Nell voice/AI service: STT → safety classifier → LLM → TTS (HANDOFF §8). Phase 2.
import { CONSENT_LEVELS } from "@nell/domain";

export function describe(): string {
  return `nell-service ready (consent levels: ${CONSENT_LEVELS.join(", ")})`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  console.log(describe());
}
