import { useEffect, useMemo, useState } from 'react';
import type { OrigamiUiState } from './scenes/Game';

const inactiveState: OrigamiUiState = {
  active: false,
  title: '',
  timer: '0:00',
  foldsLeft: 0,
  foldLimit: 0,
  hint: '',
  targetDots: [],
  confirmVisible: false,
  canUndo: false,
  canRedo: false,
  resultMode: false,
  result: null,
  score: null,
  leaderboard: [],
  submittingScore: false,
};

const emitGameCommand = (name: string) => {
  window.dispatchEvent(new Event(name));
};

export function OrigamiHud() {
  const [state, setState] = useState<OrigamiUiState>(inactiveState);
  const leaderboardRank = useMemo(() => {
    if (!state.score || state.leaderboard.length === 0) {
      return null;
    }

    const index = state.leaderboard.findIndex((entry) => entry.score === state.score?.score);
    return index >= 0 ? index + 1 : null;
  }, [state.leaderboard, state.score]);

  const progressLabel = useMemo(() => {
    if (state.foldLimit <= 0) {
      return '';
    }

    return `${state.foldsLeft}/${state.foldLimit} folds`;
  }, [state.foldLimit, state.foldsLeft]);

  useEffect(() => {
    const handleState = (event: Event) => {
      setState((event as CustomEvent<OrigamiUiState>).detail);
    };

    window.addEventListener('origami-ui-state', handleState);
    return () => window.removeEventListener('origami-ui-state', handleState);
  }, []);

  if (!state.active) {
    return null;
  }

  if (state.resultMode) {
    return (
      <div className="origami-results" aria-live="polite">
        <header className="results-topbar">
          <button className="icon-button back-button" type="button" aria-label="Back to start" onClick={() => emitGameCommand('origami:back')}>
            <span aria-hidden="true" />
          </button>

          <div className="challenge-title">
            <span className="eyebrow">Origami Master</span>
            <h1>{state.title}</h1>
          </div>
        </header>

        <main className="results-page">
          <section className="score-panel" aria-label="Result">
            <div className="score-seal" aria-label="Score">
              <span>{state.score?.score ?? '--'}</span>
              <small>%</small>
            </div>

            <div className="score-copy">
              <span className="eyebrow">Daily Challenge Complete</span>
              <h2>{state.result ?? 'Score saved'}</h2>
              <p>{state.submittingScore ? 'Saving your score...' : leaderboardRank ? `You are rank ${leaderboardRank} on today's board.` : 'Target overlay remains on the folded paper for review.'}</p>
            </div>

            <div className="score-stats" aria-label="Score details">
              <span>
                <strong>{state.score?.matched ?? 0}</strong>
                Matched
              </span>
              <span>
                <strong>{state.score?.extra ?? 0}</strong>
                Extra
              </span>
              <span>
                <strong>{state.foldLimit}</strong>
                Folds
              </span>
            </div>
          </section>

          <section className="leaderboard-page" aria-label="Leaderboard">
            <div className="leaderboard-heading">
              <span className="eyebrow">Daily Board</span>
              <h2>Leaderboard</h2>
            </div>

            {state.leaderboard.length > 0 ? (
              <ol>
                {state.leaderboard.slice(0, 10).map((entry, index) => (
                  <li key={entry.username}>
                    <span className="rank">{index + 1}</span>
                    <span className="player-name">{entry.username}</span>
                    <strong>{entry.score}%</strong>
                    <small>{entry.folds} folds</small>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="empty-board">{state.submittingScore ? 'Waiting for the leaderboard...' : 'No scores yet'}</p>
            )}
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className="origami-hud" aria-live="polite">
      <header className="origami-topbar">
        <button className="icon-button back-button" type="button" aria-label="Back to start" onClick={() => emitGameCommand('origami:back')}>
          <span aria-hidden="true" />
        </button>

        <div className="challenge-title">
          <span className="eyebrow">Origami Master</span>
          <h1>{state.title}</h1>
        </div>

        <div className="timer-pill" aria-label="Remaining time">
          <span>{state.timer}</span>
        </div>
      </header>

      <section className="paper-caption" aria-hidden="true">
        <span>Your Paper</span>
        <strong>{progressLabel}</strong>
      </section>

      <footer className="origami-bottom">
        <div className="fold-tools">
          <button
            className="target-card"
            type="button"
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              emitGameCommand('origami:target-peek-start');
            }}
            onPointerUp={(event) => {
              event.currentTarget.releasePointerCapture(event.pointerId);
              emitGameCommand('origami:target-peek-end');
            }}
            onPointerCancel={() => emitGameCommand('origami:target-peek-end')}
            onPointerLeave={() => emitGameCommand('origami:target-peek-end')}
            aria-label="Hold to overlay target marks"
          >
            <span className="target-label">Target</span>
            <strong>HOLD</strong>
          </button>

          <div className="history-actions" aria-label="Fold history">
            <button
              className="history-button"
              type="button"
              disabled={!state.canUndo}
              aria-label="Undo last fold"
              title="Undo last fold"
              onClick={() => emitGameCommand('origami:undo-fold')}
            >
              <span aria-hidden="true">{'↶'}</span>
            </button>
            <button
              className="history-button"
              type="button"
              disabled={!state.canRedo}
              aria-label="Redo fold"
              title="Redo fold"
              onClick={() => emitGameCommand('origami:redo-fold')}
            >
              <span aria-hidden="true">{'↷'}</span>
            </button>
          </div>
        </div>

        <div className="play-panel">
          {state.confirmVisible ? (
            <div className="confirm-panel" role="dialog" aria-label="Confirm fold">
              <p>Fold along this axis?</p>
              <div className="confirm-actions">
                <button type="button" className="text-button" onClick={() => emitGameCommand('origami:cancel-fold')}>
                  Adjust
                </button>
                <button type="button" className="stamp-button" onClick={() => emitGameCommand('origami:confirm-fold')}>
                  Confirm
                </button>
              </div>
            </div>
          ) : (
            <>
              {state.foldsLeft === state.foldLimit && state.foldLimit > 0 ? (
                <div className="coach-strip" aria-label="How to play">
                  <span>Drag a fold</span>
                  <span>Confirm</span>
                  <span>Match red marks</span>
                </div>
              ) : null}
              <p className="hint-text">{state.hint}</p>
            </>
          )}
        </div>
      </footer>
    </div>
  );
}
