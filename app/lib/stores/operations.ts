import { atom } from 'nanostores';

export type OperationType = 'create' | 'delete' | 'update' | 'query' | 'execute' | 'fetch';

export interface Operation {
  id: string;
  type: OperationType;
  title: string;
  description: string;
  status: 'pending' | 'success' | 'error';
  timestamp: number;
  duration?: number;
  details?: string;
}

export const operationsStore = atom<Operation[]>([]);

let operationId = 0;

export function startOperation(type: OperationType, title: string, description: string): string {
  const id = `op-${++operationId}`;
  const operation: Operation = {
    id,
    type,
    title,
    description,
    status: 'pending',
    timestamp: Date.now(),
  };

  operationsStore.set([...operationsStore.get(), operation]);
  return id;
}

export function completeOperation(id: string, status: 'success' | 'error' = 'success', details?: string) {
  const operations = operationsStore.get();
  const operation = operations.find(op => op.id === id);
  
  if (operation) {
    operation.status = status;
    operation.duration = Date.now() - operation.timestamp;
    if (details) operation.details = details;
    operationsStore.set([...operations]);
  }
}

export function clearOperations() {
  operationsStore.set([]);
}
