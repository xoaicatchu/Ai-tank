import type { MatchResult } from '@tl/protocol';

export interface User { id: string; name: string; username: string | null; passwordHash: string | null; elo: number; wins: number; games: number; xp: number }
export interface MatchRecord {
  id: string; engine: string; map: string; mode: string; seed: number; ranked: boolean; startedAt: Date; result: MatchResult;
  /** tank id → account id, humans only */
  humans: Set<string>; elo: Record<string, { before: number; delta: number }>; replay: Buffer;
}
export interface HistoryRow { id: string; map: string; mode: string; ranked: boolean; at: string; won: boolean; eloDelta: number; damage: number; kills: number; hasReplay: boolean; players: { name: string; team: number; type: string; won: boolean }[] }
export interface Store {
  readonly kind: 'postgres' | 'memory';
  createUser(name: string): Promise<User>;
  user(id: string): Promise<User | null>;
  byUsername(username: string): Promise<User | null>;
  /** turns a guest into an account and keeps its progress; null when the name is taken */
  claim(id: string, username: string, passwordHash: string): Promise<User | null>;
  rename(id: string, name: string): Promise<User | null>;
  recordMatch(m: MatchRecord): Promise<void>;
  history(userId: string): Promise<HistoryRow[]>;
  replay(matchId: string): Promise<Buffer | null>;
  top(n: number): Promise<User[]>;
  ping(): Promise<void>;
  close(): Promise<void>;
}
