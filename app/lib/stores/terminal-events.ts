import { atom } from 'nanostores';

export interface TerminalEvent {
  id: string;
  type: 'command' | 'output' | 'error' | 'success';
  content: string;
  timestamp: number;
}

export const terminalEventsStore = atom<TerminalEvent[]>([]);

let eventId = 0;

export function addTerminalEvent(type: TerminalEvent['type'], content: string) {
  const id = `term-${++eventId}`;
  const event: TerminalEvent = {
    id,
    type,
    content,
    timestamp: Date.now(),
  };

  const events = terminalEventsStore.get();
  terminalEventsStore.set([...events, event]);
  
  return id;
}

export function clearTerminalEvents() {
  terminalEventsStore.set([]);
}

export function getTerminalEvents() {
  return terminalEventsStore.get();
}
