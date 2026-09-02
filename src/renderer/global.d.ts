interface SelectionerulAPI {
  authStatus(): Promise<boolean>;
  startAuth(): Promise<{ userCode: string; verificationUri: string }>;
  listModels(): Promise<Array<{ id: string; name: string }>>;
  send(messages: Array<any>, model?: string): Promise<void>;
  stop(): Promise<void>;
  minimize(): Promise<void>;
  hide(): Promise<void>;

  onSelection(
    cb: (payload: { text: string; error?: string }) => void,
  ): () => void;
  onDelta(cb: (delta: string) => void): () => void;
  onDone(cb: () => void): () => void;
  onError(cb: (message: string) => void): () => void;
  onAuthChanged(cb: (signedIn: boolean) => void): () => void;
  onAuthError(cb: (message: string) => void): () => void;
}

declare global {
  interface Window {
    selectionerul: SelectionerulAPI;
  }
}

export {};
