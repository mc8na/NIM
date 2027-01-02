import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, applyMove } from '../web/game.mjs';
import { dailyBoard, recordDailyResult, saveDailyGame, loadDailyStats } from '../web/daily.mjs';
import { appSharePayload, dailySharePayload, publicAppUrl, shareText } from '../web/share.mjs';

function fixture() {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  const date = '2026-12-27';
  let game = newGame('one', 'hard', 'player1', dailyBoard(date), false, 'last-wins');
  game.id = `daily-${date}`;
  while (game.phase === 'playing') {
    const row = game.rows.findIndex(n => n > 0);
    game = applyMove(game, row, game.rows[row]);
  }
  saveDailyGame(storage, date, game);
  recordDailyResult(storage, date, game);
  return { date, game, stats: loadDailyStats(storage) };
}

test('public URLs derive from the HTTPS application base only', () => {
  assert.equal(publicAppUrl('https://mc8na.github.io/NIM/index.html?x=1#test'), 'https://mc8na.github.io/NIM/');
  assert.equal(publicAppUrl('https://example.com/nim/app.mjs'), 'https://example.com/nim/');
  for (const url of ['http://localhost:4173/', 'https://localhost/', 'https://192.168.1.1/', 'https://[::1]/', 'file:///app/index.html', 'https://server.local/', 'https://example.com.evil.local/']) {
    assert.equal(publicAppUrl(url), null);
  }
});

test('app and daily payloads are localized, deterministic and exclude private data', () => {
  const { date, game, stats } = fixture();
  game.playerName = 'Private Name';
  stats.results[date].hint = 'secret hint';
  const before = JSON.stringify({ game, stats });
  const url = 'https://mc8na.github.io/NIM/';
  assert.deepEqual(appSharePayload('en', url), { title: 'NIM', text: 'Try NIM, a game of strategy.', url });
  const payload = dailySharePayload('en', url, date, game, stats);
  assert.deepEqual(payload, dailySharePayload('en', url, date, game, stats));
  assert.match(shareText(payload), /NIM Daily Challenge 2026-12-27\n(Win|Loss) - \d+ moves?\n🔥 Streak: \d+\nhttps:\/\/mc8na.github.io\/NIM\//);
  assert.doesNotMatch(shareText(payload), /Private Name|secret hint|daily-2026|board|rowsBefore/);
  assert.match(shareText(dailySharePayload('es', url, date, game, stats)), /Desafío diario.*2026-12-27/);
  assert.match(shareText(dailySharePayload('fr', url, date, game, stats)), /Défi quotidien.*2026-12-27/);
  assert.equal(JSON.stringify({ game, stats }), before);
  assert.equal(shareText(appSharePayload('en', url)), `Try NIM, a game of strategy.\n${url}`);
});

test('only matching completed persisted results can be shared', () => {
  const { date, game, stats } = fixture();
  const url = 'https://example.com/nim/';
  assert.equal(dailySharePayload('en', url, date, { ...game, phase: 'playing' }, stats), null);
  assert.equal(dailySharePayload('en', url, date, game, { ...stats, results: {} }), null);
  assert.equal(dailySharePayload('en', url, '2026-12-28', game, stats), null);
  assert.equal(dailySharePayload('en', null, date, game, stats), null);
});
