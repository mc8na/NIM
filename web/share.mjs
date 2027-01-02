import { dayDifference } from './daily.mjs';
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
        ['localhost', 'local', 'internal', 'lan', 'home', 'test', 'invalid', 'example'].includes(labels.at(-1))) return null;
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
  let streak = 0;
  try {
    dayDifference(date, date);
    const dates = Object.keys(stats.results).filter(day => day <= date).sort().reverse();
    let previous = null;
    for (const day of dates) {
      if (previous && dayDifference(day, previous) !== 1) break;
      if (stats.results[day]?.winner !== 'player1') break;
      streak++;
      previous = day;
    }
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
