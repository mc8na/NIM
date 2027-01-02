import { dailyStreakForDate } from './daily.mjs';
import { validGame } from './game.mjs';
import { t } from './i18n.mjs';

export function publicAppUrl(base) {
  try {
    const url = new URL(base);
    const host = url.hostname.toLowerCase();
    const labels = host.split('.');
    if (url.protocol !== 'https:' || url.username || url.password ||
        host.includes(':') || labels.length < 2 ||
        labels.some(label => !label || !/^[a-z0-9-]+$/.test(label)) ||
        /^\d+$/.test(labels.at(-1)) ||
        ['localhost', 'local', 'localdomain', 'internal', 'lan', 'home', 'arpa', 'onion', 'test', 'invalid', 'example'].includes(labels.at(-1))) return null;
    return new URL('.', url).href;
  } catch {
    return null;
  }
}

export function appSharePayload(locale, url) {
  if (!url || publicAppUrl(url) !== url) return null;
  return { title: 'NIM', text: t(locale, 'shareInvitation'), url };
}

export function dailySharePayload(locale, url, date, game, stats) {
  if (!url || publicAppUrl(url) !== url || !stats?.results || !validGame(game) ||
      game.phase !== 'finished' || !game.historyComplete || game.id !== `daily-${date}` ||
      game.mode !== 'one' || game.difficulty !== 'hard' || game.initialTurn !== 'player1' || game.learningMode) return null;
  const result = stats.results[date];
  if (!result || result.id !== game.id || result.date !== date || result.winner !== game.winner ||
      result.rule !== game.rule || !Array.isArray(result.board) ||
      JSON.stringify(result.board) !== JSON.stringify(game.initialRows)) return null;
  let streak;
  try {
    streak = dailyStreakForDate(stats, date);
  } catch {
    return null;
  }
  return {
    title: 'NIM',
    text: `${t(locale, 'shareDailyTitle')} ${date}\n${t(locale, result.winner === 'player1' ? 'shareWin' : 'shareLoss')} - ${t(locale, 'shareMoves', { count: game.history.length })}\n🔥 ${t(locale, 'shareStreak', { count: streak })}`,
    url
  };
}

export function shareText(payload) {
  return `${payload.text}\n${payload.url}`;
}
