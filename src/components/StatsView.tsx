import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { PRESET_LIST } from '../game/rulesets';
import { Difficulty, StoredStats } from '../game/types';

interface StatsViewProps {
  stats: StoredStats;
  onResetStats: () => void;
}

export const StatsView: React.FC<StatsViewProps> = ({ stats, onResetStats }) => {
  const [confirmClear, setConfirmClear] = useState(false);

  const aiTotal = stats.wins + stats.losses;
  const onlineTotal = stats.onlineWins + stats.onlineLosses;
  const totalGames = aiTotal + onlineTotal;
  const totalWins = stats.wins + stats.onlineWins;
  const winRate = totalGames > 0 ? Math.round((totalWins / totalGames) * 100) : 0;

  return (
    <div className="w-full max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#ECC36B]">Stored Locally on This Device</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F1EAE0] mt-1">
            Match Record
          </h1>
        </div>

        {totalGames > 0 && (
          <div className="flex items-center gap-2">
            {confirmClear ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onResetStats();
                    setConfirmClear(false);
                  }}
                  className="min-h-[38px] px-3 rounded-lg bg-[#B83B2C] text-white text-xs font-semibold hover:bg-[#D45544] cursor-pointer"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="min-h-[38px] px-3 rounded-lg bg-[#2A231E] text-[#C9BEAB] text-xs hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg bg-[#1A1613] border border-[#312A24] text-xs text-[#C9BEAB] hover:text-[#E38578] hover:border-[#B83B2C]/50 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Clear Record</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Primary KPI strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        {[
          { label: 'Games Played', value: String(totalGames) },
          { label: 'Win Rate', value: totalGames > 0 ? `${winRate}%` : '—' },
          { label: 'Best AI Streak', value: String(stats.bestStreak) },
          { label: 'Total Captures', value: String(stats.totalCaptures) },
        ].map((metric) => (
          <div
            key={metric.label}
            className="rounded-2xl bg-[#1A1613] border border-[#312A24] p-4 sm:p-5"
          >
            <div className="font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-[#F1EAE0]">
              {metric.value}
            </div>
            <div className="text-xs text-[#9C9080] mt-1">{metric.label}</div>
          </div>
        ))}
      </div>

      {/* Breakdown by ruleset & opponent */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-2xl bg-[#1A1613] border border-[#312A24] p-5 space-y-3">
          <h2 className="font-display text-base font-semibold text-[#F1EAE0]">By Ruleset</h2>
          <div className="divide-y divide-[#29221D]">
            {PRESET_LIST.map((preset) => {
              const rec = stats.byRuleset[preset.id] ?? { wins: 0, losses: 0 };
              const tot = rec.wins + rec.losses;
              return (
                <div key={preset.id} className="flex items-center justify-between py-2.5 text-sm">
                  <span className="text-[#EDE4D3]">{preset.shortName}</span>
                  <span className="font-mono tabular-nums text-xs text-[#B4A796]">
                    {tot === 0 ? 'No matches' : `${rec.wins}W · ${rec.losses}L`}
                  </span>
                </div>
              );
            })}
            {stats.byRuleset.custom && (
              <div className="flex items-center justify-between py-2.5 text-sm">
                <span className="text-[#EDE4D3]">Custom</span>
                <span className="font-mono tabular-nums text-xs text-[#B4A796]">
                  {stats.byRuleset.custom.wins}W · {stats.byRuleset.custom.losses}L
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="rounded-2xl bg-[#1A1613] border border-[#312A24] p-5 space-y-3">
          <h2 className="font-display text-base font-semibold text-[#F1EAE0]">By Opponent</h2>
          <div className="divide-y divide-[#29221D]">
            {(['novice', 'strategist', 'master'] as Difficulty[]).map((diff) => {
              const rec = stats.byDifficulty[diff];
              const tot = rec.wins + rec.losses;
              return (
                <div key={diff} className="flex items-center justify-between py-2.5 text-sm">
                  <span className="capitalize text-[#EDE4D3]">Computer · {diff}</span>
                  <span className="font-mono tabular-nums text-xs text-[#B4A796]">
                    {tot === 0 ? 'No matches' : `${rec.wins}W · ${rec.losses}L`}
                  </span>
                </div>
              );
            })}
            <div className="flex items-center justify-between py-2.5 text-sm">
              <span className="text-[#EDE4D3]">Online Multiplayer</span>
              <span className="font-mono tabular-nums text-xs text-[#B4A796]">
                {onlineTotal === 0 ? 'No matches' : `${stats.onlineWins}W · ${stats.onlineLosses}L`}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Recent matches */}
      <div className="rounded-2xl bg-[#1A1613] border border-[#312A24] p-5 space-y-3">
        <h2 className="font-display text-base font-semibold text-[#F1EAE0]">Recent Matches</h2>
        {stats.recentMatches.length === 0 ? (
          <p className="text-sm text-[#8E8274] py-4">
            Complete a game against the computer or online to track your win rate, captures, and streaks here.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <caption className="visually-hidden">Recent Royal Game of Ur match results</caption>
              <thead>
                <tr className="border-b border-[#312A24] text-[#9C9080]">
                  <th scope="col" className="py-2 pr-3 font-medium">Result</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Ruleset</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Opponent</th>
                  <th scope="col" className="py-2 pr-3 font-medium text-right">Turns</th>
                  <th scope="col" className="py-2 font-medium text-right">Takes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#26201B] tabular-nums font-mono">
                {stats.recentMatches.map((m) => {
                  const didWin = typeof m.won === 'boolean' ? m.won : m.winner === 'light';
                  const opponentLabel =
                    m.mode === 'online'
                      ? m.opponentName
                        ? `Online · ${m.opponentName}`
                        : 'Online'
                      : m.difficulty;
                  return (
                    <tr key={m.id}>
                      <td
                        className={`py-2.5 pr-3 font-sans font-semibold ${
                          didWin ? 'text-[#ECC36B]' : 'text-[#A6B8CE]'
                        }`}
                      >
                        {didWin ? 'Won' : 'Lost'}
                      </td>
                      <td className="py-2.5 pr-3 font-sans text-[#EDE4D3]">{m.rulesetName}</td>
                      <td className="py-2.5 pr-3 font-sans capitalize text-[#C9BEAB]">
                        {opponentLabel}
                      </td>
                      <td className="py-2.5 pr-3 text-right text-[#D6CBB9]">{m.turns}</td>
                      <td className="py-2.5 text-right text-[#D6CBB9]">{m.playerCaptures}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
