import { AsyncLocalStorage } from "node:async_hooks";

export type RlsContext = {
  actorId?: string;
  registrationReference?: string;
  idempotencyKey?: string;
  ticketCode?: string;
  proofObjectKey?: string;
  waitlistReference?: string;
  supportRequestId?: string;
};

const contextStorage = new AsyncLocalStorage<RlsContext>();

export function currentRlsContext() {
  return contextStorage.getStore();
}

export function runWithRlsContext<T>(context: RlsContext, callback: () => T): T {
  return contextStorage.run(context, callback);
}
