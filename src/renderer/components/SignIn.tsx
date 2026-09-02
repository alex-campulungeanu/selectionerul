import React from "react";

interface SignInProps {
  userCode?: string;
  error?: string;
  busy?: boolean;
  onSignIn: () => void;
}

export default function SignIn({
  userCode,
  error,
  busy,
  onSignIn,
}: SignInProps): JSX.Element {
  return (
    <div className="signin">
      <h2>Sign in to GitHub Copilot</h2>
      <p>
        To use the assistant, sign in via GitHub. Click the button, open the
        link and enter the code shown.
      </p>
      {error && <p className="error">{error}</p>}
      {userCode ? (
        <div className="code-box">
          <strong>{userCode}</strong>
          <p>Open the verification URL and enter this code.</p>
        </div>
      ) : null}
      <div className="actions">
        <button onClick={onSignIn} disabled={busy}>
          {busy ? "Starting…" : "Sign in"}
        </button>
      </div>
    </div>
  );
}
