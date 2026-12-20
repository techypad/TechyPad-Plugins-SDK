export interface PressContext {
  readonly actionId: string;
  setTitle(title: string): void;
}

export type PressHandler = (context: PressContext) => void;

export function simulate(folder: string, options?: {
  watch?: boolean;
  log?: (...parts: string[]) => void;
}): Promise<void>;
