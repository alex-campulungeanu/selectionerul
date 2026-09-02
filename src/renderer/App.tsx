import React, { useCallback, useEffect, useRef, useState } from "react";
import SignIn from "./components/SignIn";
import SelectionChatPanel from "./components/SelectionChatPanel";
import { Header } from "./components/Header";

type ModelType = { id: string; name: string };

const PRESETS: ModelType[] = [
  { id: "explain", name: "Explain" },
  { id: "summarize", name: "Summarize" },
  { id: "answer", name: "Answer" },
  { id: "translate", name: "Translate" },
  { id: "rephrase", name: "Rephrase" },
];

export default function App(): JSX.Element {
  const [signedIn, setSignedIn] = useState<boolean>(false);
  const [userCode, setUserCode] = useState<string>("");
  const [authError, setAuthError] = useState<string>("");
  const [signingIn, setSigningIn] = useState<boolean>(false);

  const [models, setModels] = useState<ModelType[]>([]);
  const [model, setModel] = useState<string>(
    () => localStorage.getItem("model") || "",
  );

  const [prompt, setPrompt] = useState<string>("");
  const [answer, setAnswer] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [streaming, setStreaming] = useState<boolean>(false);

  const promptRef = useRef<HTMLInputElement | null>(null);
  const answerRef = useRef<HTMLDivElement | null>(null);

  const refreshAuth = useCallback(async () => {
    const isSignedIn = await window.selectionerul.authStatus();
    setSignedIn(isSignedIn);
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  useEffect(() => {
    if (!signedIn || models.length) return;
    (async () => {
      try {
        const list = await window.selectionerul.listModels();
        setModels(list);
        const saved = localStorage.getItem("model");
        if (!saved && list.length) setModel(list[0].id);
      } catch {
        setModels([{ id: "gpt-4o", name: "gpt-4o" }]);
      }
    })();
  }, [signedIn, models.length]);

  useEffect(() => {
    const offAuthChanged = window.selectionerul.onAuthChanged(() => {
      setSigningIn(false);
      setUserCode("");
      refreshAuth();
    });
    const offAuthError = window.selectionerul.onAuthError((message) => {
      setAuthError(message);
      setSigningIn(false);
    });
    const offSelection = window.selectionerul.onSelection(
      ({ text, error: selError }) => {
        setError(selError || "");
        if (text) {
          setPrompt(text);
        } else if (!selError) {
          setError("No text was selected.");
        }
        promptRef.current?.focus();
        promptRef.current?.select();
      },
    );
    const offDelta = window.selectionerul.onDelta((delta) => {
      setAnswer((prev) => prev + delta);
    });
    const offDone = window.selectionerul.onDone(() => setStreaming(false));
    const offError = window.selectionerul.onError((message) => {
      setStreaming(false);
      setError(message);
    });

    return () => {
      offAuthChanged();
      offAuthError();
      offSelection();
      offDelta();
      offDone();
      offError();
    };
  }, [refreshAuth]);

  useEffect(() => {
    if (answerRef.current)
      answerRef.current.scrollTop = answerRef.current.scrollHeight;
  }, [answer]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") window.selectionerul.hide();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleModelChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setModel(e.target.value);
    localStorage.setItem("model", e.target.value);
  };

  /**
   * Sends a request to the model using either a preset instruction
   * or the current prompt input.
   *
   * @param instruction Optional preset text (e.g. "Explain", "Summarize").
   * If omitted, the function uses the trimmed value from `prompt`.
   */
  const ask = useCallback(
    (instruction?: string) => {
      if (streaming) return;
      const question = instruction
        ? `${instruction}\n\n---\n${prompt.trim()}`
        : prompt.trim();
      const messages = [
        {
          role: "system",
          content:
            "You are a concise assistant embedded in a desktop tool. " +
            "Answer directly in plain text, no preamble.",
        },
        {
          role: "user",
          content: question,
        },
      ];

      setStreaming(true);
      setAnswer("");
      setError("");
      window.selectionerul.send(messages, model);
      setPrompt("");
    },
    [streaming, prompt, model],
  );

  const handleSend = () => (streaming ? window.selectionerul.stop() : ask());

  const handleSignIn = async () => {
    setAuthError("");
    setSigningIn(true);
    try {
      const { userCode: code } = await window.selectionerul.startAuth();
      setUserCode(code);
    } catch (err: any) {
      setAuthError(err.message);
      setSigningIn(false);
    }
  };

  return (
    <>
      <Header
        isSignedIn={signedIn}
        models={models}
        selectedModel={model}
        onModelChange={handleModelChange}
      />

      {!signedIn && (
        <SignIn
          userCode={userCode}
          error={authError}
          busy={signingIn}
          onSignIn={handleSignIn}
        />
      )}

      {signedIn && (
        <SelectionChatPanel
          prompt={prompt}
          streaming={streaming}
          presets={PRESETS}
          answer={answer}
          error={error}
          promptRef={promptRef}
          answerRef={answerRef}
          onSend={handleSend}
          onSetPrompt={setPrompt}
          onAsk={ask}
        />
      )}
    </>
  );
}
