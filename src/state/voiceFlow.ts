export type VoiceStep =
  | { type: 'idle' }
  | { type: 'listening' }
  | { type: 'searching'; query: string }
  | { type: 'navigating'; destination: string }
  | { type: 'error'; message: string };

export type VoiceAction =
  | { type: 'START_LISTENING' }
  | { type: 'SEARCH'; query: string }
  | { type: 'NAVIGATE'; destination: string }
  | { type: 'FAIL'; message: string }
  | { type: 'RESET' };

export function voiceFlow(state: VoiceStep, action: VoiceAction): VoiceStep {
  switch (action.type) {
    case 'START_LISTENING':
      return { type: 'listening' };
    case 'SEARCH':
      return { type: 'searching', query: action.query };
    case 'NAVIGATE':
      return { type: 'navigating', destination: action.destination };
    case 'FAIL':
      return { type: 'error', message: action.message };
    case 'RESET':
      return { type: 'idle' };
  }
}
