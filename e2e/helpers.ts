import { expect, type APIRequestContext, type Browser, type Page } from '@playwright/test';

export const ADMIN_PIN = '2204';

export interface Player {
  id: string;
  name: string;
  points: number;
  wins: number;
  rank: number;
  title: string;
}

/** Makes n distinct 480px JPEG data URLs (colored "faces"), drawn on a canvas in a throwaway page. */
export async function makePhotos(browser: Browser, n: number): Promise<string[]> {
  const page = await browser.newPage();
  try {
    return await page.evaluate((count) => {
      const out: string[] = [];
      for (let i = 0; i < count; i++) {
        const c = document.createElement('canvas');
        c.width = c.height = 480;
        const g = c.getContext('2d')!;
        g.fillStyle = `hsl(${(i * 47) % 360} 55% 45%)`;
        g.fillRect(0, 0, 480, 480);
        g.fillStyle = '#f1d3b5';
        g.beginPath();
        g.arc(240, 250, 130, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#222';
        g.font = 'bold 120px sans-serif';
        g.textAlign = 'center';
        g.fillText(String(i + 1), 240, 290);
        out.push(c.toDataURL('image/jpeg', 0.8));
      }
      return out;
    }, n);
  } finally {
    await page.close();
  }
}

export async function joinPlayer(request: APIRequestContext, name: string, photo: string): Promise<Player> {
  const res = await request.post('/api/players', { data: { name, photo } });
  expect(res.status(), await res.text()).toBe(201);
  return res.json();
}

/** Admin API client (logs in with the PIN once). */
export async function adminClient(request: APIRequestContext) {
  const login = await request.post('/api/admin/login', { data: { pin: ADMIN_PIN } });
  expect(login.ok()).toBeTruthy();
  const { token } = await login.json();
  const headers = { Authorization: `Bearer ${token}` };
  const ok = async (p: Promise<import('@playwright/test').APIResponse>) => {
    const res = await p;
    expect(res.ok(), `${res.url()} -> ${res.status()} ${await res.text()}`).toBeTruthy();
    return res.json();
  };
  return {
    token,
    startGame: (name: string): Promise<{ id: number; name: string }> =>
      ok(request.post('/api/admin/games', { headers, data: { name } })),
    pickWinner: (gameId: number, playerId: string) =>
      ok(request.post(`/api/admin/games/${gameId}/winner`, { headers, data: { playerId } })),
    undoWinner: (gameId: number) => ok(request.delete(`/api/admin/games/${gameId}/winner`, { headers })),
    cancelGame: (gameId: number) => ok(request.post(`/api/admin/games/${gameId}/cancel`, { headers, data: {} })),
    /** Plays one whole game: start it and give the lone win (100 points) to playerId. Returns the game id. */
    async play(name: string, playerId: string) {
      const g = await this.startGame(name);
      await this.pickWinner(g.id, playerId);
      return g.id;
    },
    /** Cancels a game left running by an earlier spec, so every spec starts between games. */
    async cancelRunning() {
      const state = await (await request.get('/api/state')).json();
      if (state.currentGame) await this.cancelGame(state.currentGame.id);
    },
  };
}

export async function getState(request: APIRequestContext): Promise<{
  currentGame: { id: number; name: string } | null;
  leaderboard: Player[];
  lastWinner?: { gameName: string } | null;
}> {
  return (await request.get('/api/state')).json();
}

/** The full leaderboard rows on /tv, in DOM order (CSS selectors on purpose: the board is aria-hidden during a celebration). */
export function tvRows(page: Page) {
  return page.locator('.tv-board .tv-row');
}

export async function tvBoard(page: Page) {
  return tvRows(page).evaluateAll((rows) =>
    rows.map((r) => ({
      name: r.querySelector('.tv-name')!.textContent!.trim(),
      points: Number(r.querySelector('.tv-wins')!.textContent!.trim()),
      rank: Number(r.querySelector('.tv-rank')!.textContent!.trim()),
      tone: /tv-row-(gold|silver|bronze|plain)/.exec(r.className)?.[1] ?? '',
    })),
  );
}
