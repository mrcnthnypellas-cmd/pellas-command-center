import type { CoachMessage, Workspace } from '@/types';
import { simulatedCoach } from './simulated';

export type CoachReply = Pick<CoachMessage, 'text' | 'points' | 'closing' | 'actions'>;

/**
 * The contract a coach must meet. The prototype uses fixed rules over the user's own records; no AI
 * service is contacted. To add a real model later, implement this against a SERVER endpoint (never call
 * a model API with a key from the browser), send only the records needed, and swap `coach` below.
 */
export interface CoachProvider {
  readonly simulated: boolean;
  reply(message: string, ws: Workspace): Promise<CoachReply>;
}
export const coach: CoachProvider = simulatedCoach;

export const SUGGESTED = [
  'What should I prioritize today?',
  'Which of my goals am I neglecting?',
  'How is my business project progressing?',
  'Help me organize my week.',
  'What should I improve this month?',
  'Break my biggest goal into smaller tasks.',
  'Help me organize my business ideas.',
  'How productive have I been?',
];
