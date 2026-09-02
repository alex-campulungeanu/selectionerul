import React from "react";

type Model = { id: string; name: string };

interface HeaderProps {
  isSignedIn: boolean;
  models: Model[];
  selectedModel: string;
  onModelChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
}

export function Header({
  isSignedIn,
  models,
  selectedModel,
  onModelChange,
}: HeaderProps): JSX.Element {
  return (
    <header className="drag">
      <span className="title">Selectionerul</span>
      {isSignedIn && (
        <select
          className="no-drag"
          value={selectedModel}
          onChange={onModelChange}
        >
          {models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      )}
      <button
        className="no-drag icon"
        title="Minimize"
        onClick={() => window.selectionerul.minimize()}
      >
        –
      </button>
      <button
        className="no-drag icon"
        title="Hide (Esc)"
        onClick={() => window.selectionerul.hide()}
      >
        ×
      </button>
    </header>
  );
}
