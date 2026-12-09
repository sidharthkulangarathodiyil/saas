/**
 * Inbound SMS keyword handling. Canadian carriers expect English and French keywords.
 * STOP must take effect immediately and be confirmed with one final message.
 */
export type SmsKeyword = 'stop' | 'start' | 'help' | 'none';

const STOP = ['STOP', 'ARRET', 'ARRÊT', 'UNSUBSCRIBE', 'CANCEL', 'END', 'QUIT', 'STOPALL', 'DESABONNER', 'DÉSABONNER'];
const START = ['START', 'UNSTOP', 'YES', 'OUI', 'DEBUT', 'DÉBUT'];
const HELP = ['HELP', 'INFO', 'AIDE'];

export function parseSmsKeyword(body: string): SmsKeyword {
  const w = body.trim().toUpperCase().replace(/[.!?]+$/, '');
  if (STOP.includes(w)) return 'stop';
  if (START.includes(w)) return 'start';
  if (HELP.includes(w)) return 'help';
  return 'none';
}

export interface KeywordResult {
  keyword: SmsKeyword;
  /** New SMS permission for this person, or undefined if unchanged. */
  smsAllowed?: boolean;
  /** Auto-reply text, or undefined to send none. */
  reply?: string;
  /** True when the message should reach the agent's Replies inbox. */
  toAgent: boolean;
}

export function handleInboundSms(body: string, agentName: string, alreadyStopped: boolean): KeywordResult {
  const k = parseSmsKeyword(body);
  switch (k) {
    case 'stop':
      return { keyword: k, smsAllowed: false, toAgent: false,
        reply: alreadyStopped ? undefined : `You won't get more texts from ${agentName}. Reply START to get them again.` };
    case 'start':
      return { keyword: k, smsAllowed: true, toAgent: false,
        reply: `You're back on. ${agentName} can text you again. Reply STOP any time.` };
    case 'help':
      return { keyword: k, toAgent: true, reply: `Texts from ${agentName} via Keyline. Reply STOP to opt out.` };
    default:
      // A real question. Never auto-answer content; route it to the agent.
      return { keyword: k, toAgent: true, reply: alreadyStopped ? undefined : `Thanks! ${agentName} will get back to you soon.` };
  }
}
