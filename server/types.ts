// Shared between server and client (client uses `import type` only).

export interface LeaderboardEntry {
  id: string;
  name: string;
  photoUrl: string;
  /** Total score: game placings (100 for a lone winner; 150/100/50 for 1st/2nd/3rd) plus manual adjustments. */
  points: number;
  /** Number of games won outright (1st place). */
  wins: number;
  /** Competition rank by points: tied players share a rank (1, 1, 3). */
  rank: number;
  /** Festive title under their name: special for the top 3, otherwise a unique rotating one. */
  title: string;
}

export interface Placing {
  place: 1 | 2 | 3;
  points: number;
  player: { id: string; name: string; photoUrl: string };
}

export interface CurrentGame {
  id: number;
  name: string;
  startedAt: number;
}

export interface LastWinner {
  gameId: number;
  gameName: string;
  endedAt: number;
  /** The 1st-place player. */
  player: { id: string; name: string; photoUrl: string };
  /** Everyone placed in that game, 1st first (1 to 3 entries). */
  placings: Placing[];
}

export interface PartyState {
  currentGame: CurrentGame | null;
  leaderboard: LeaderboardEntry[];
  lastWinner: LastWinner | null;
  /** True while the TV shows the end-of-night final standings (until the admin turns it off). */
  finale: boolean;
}

export interface HistoryEntry {
  id: number;
  name: string;
  status: 'running' | 'finished' | 'cancelled';
  startedAt: number;
  endedAt: number | null;
  /** 1st place, or null if none (running, cancelled, or winner undone). */
  winner: { id: string; name: string } | null;
  placings: { place: 1 | 2 | 3; id: string; name: string; points: number }[];
}

/** Socket.IO events sent server -> client. */
export interface ServerToClientEvents {
  state: (state: PartyState) => void;
  /** Fired once when the admin picks a winner (TV uses it to celebrate). */
  winner: (winner: LastWinner) => void;
  /** Fired when the admin undoes a game's winner (TV stops celebrating it). */
  winnerUndone: (info: { gameId: number }) => void;
  /** Admin test button: fly Santa's sleigh across the TV now. */
  sleigh: () => void;
}
