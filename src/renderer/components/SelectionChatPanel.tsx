import React from "react";

type Preset = { id: string; name: string };

interface SelectionChatPanelProps {
  prompt: string;
  streaming: boolean;
  presets: Preset[];
  answer: string;
  error: string;
  promptRef: React.RefObject<HTMLInputElement>;
  answerRef: React.RefObject<HTMLDivElement>;
  onSend: () => void;
  onSetPrompt: (value: string) => void;
  onAsk: (presetName?: string) => void;
}

export default function SelectionChatPanel({
  prompt,
  streaming,
  presets,
  answer,
  error,
  promptRef,
  answerRef,
  onSend,
  onSetPrompt,
  onAsk,
}: SelectionChatPanelProps): JSX.Element {
  return (
    <main>
      <div className="row">
        <input
          ref={promptRef}
          type="text"
          placeholder="Ask something… (Enter to send)"
          value={prompt}
          onChange={(e) => onSetPrompt(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && onAsk()}
        />
        <button id="send" onClick={onSend}>
          {streaming ? "Stop" : "Send"}
        </button>
      </div>

      <div className="row presets">
        {presets.map((preset) => (
          <button key={preset.id} onClick={() => onAsk(preset.name)}>
            {preset.name}
          </button>
        ))}
      </div>

      <label className="label">Response</label>
      <div ref={answerRef} className="answer">
        {answer}
      </div>
      {error && <p className="error">{error}</p>}
    </main>
  );
}
