import { optimize } from './engine/optimize';
import type { Plan } from './engine/types';

self.onmessage = (e: MessageEvent<Plan>) => {
  const res = optimize(e.data);
  (self as unknown as Worker).postMessage(res);
};
