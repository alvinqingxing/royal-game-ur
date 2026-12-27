import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Dices, Flag, Link2, LogOut, Radio, Share2, Users, Wifi } from 'lucide-react';
import {
  playBearOffSound,
  playCaptureSound,
  playDiceRollSound,
  playMoveSound,
  playRosetteSound,
  playVictorySound,
} from '../game/audio';
import { saveMatchResult } from '../game/storage';
import { MobileBoardZoom, RulesConfig, StoredStats } from '../game/types';
import { useMultiplayer } from '../hooks/useMultiplayer';
import { PWAInstallButton } from './PWAInstallButton';
import { TetrahedralDice } from './TetrahedralDice';
import { UrBoard } from './UrBoard';

interface OnlinePlayViewProps {
  rules: RulesConfig;
  onOpenRules: () => void;
  initialRoomCode?: string | null;
  onOnlineMatchRecorded?: (stats: StoredStats) => void;
  mobileZoom?: MobileBoardZoom;
  onToggleMobileZoom?: () => void;
  onInRoomChange?: (inRoom: boolean) => void;
}

const EMOTES = ['Good luck!', 'Nice move!', 'Oh no!', 'Good game!'];

export const OnlinePlayView: React.FC<OnlinePlayViewProps> = ({
  rules,
  onOpenRules,
  initialRoomCode = null,
  onOnlineMatchRecorded,
  mobileZoom = 'fit',
  onToggleMobileZoom,
  onInRoomChange,
}) => {
  const mp = useMultiplayer();
  const [isMobileNarrow, setIsMobileNarrow] = useState(
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const update = () => setIsMobileNarrow(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    onInRoomChange?.(Boolean(mp.room));
  }, [mp.room, onInRoomChange]);

  const isMobileFit = isMobileNarrow && mobileZoom === 'fit';
  const [displayName, setDisplayName] = useState(() => {
    try {
      return localStorage.getItem('ur_player_name_v1') || '';
    } catch {
      return '';
    }
  });
  const [joinCode, setJoinCode] = useState(() => (initialRoomCode ? initialRoomCode.toUpperCase() : ''));
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const [orientation, setOrientation] = useState<'auto' | 'horizontal' | 'vertical'>('auto');
  const [emoteNotice, setEmoteNotice] = useState<string | null>(null);
  const [diceAnimating, setDiceAnimating] = useState(false);
  const [confirmForfeit, setConfirmForfeit] = useState(false);
  const recordedWinTsRef = useRef<number>(0);

  const effectiveName = displayName.trim() || 'Traveler';

  useEffect(() => {
    try {
      if (displayName.trim()) localStorage.setItem('ur_player_name_v1', displayName.trim().slice(0, 18));
    } catch {
      // ignore
    }
  }, [displayName]);

  // Trigger sound effects and dice tumble animation on incoming server events
  const lastEventTs = mp.room?.lastEvent?.timestamp ?? 0;
  useEffect(() => {
    const ev = mp.room?.lastEvent;
    if (!ev) return;

    if (ev.type === 'roll' || ev.type === 'skip') {
      playDiceRollSound();
      setDiceAnimating(true);
      const id = window.setTimeout(() => setDiceAnimating(false), 380);
      return () => window.clearTimeout(id);
    }
    if (ev.type === 'capture') playCaptureSound();
    else if (ev.type === 'rosette') playRosetteSound();
    else if (ev.type === 'bearOff') playBearOffSound();
    else if (ev.type === 'win') playVictorySound();
    else if (ev.type === 'move') playMoveSound();
  }, [lastEventTs, mp.room?.lastEvent]);

  // Record finished online matches in local stats once per match finish
  useEffect(() => {
    const r = mp.room;
    if (!r || r.phase !== 'GAME_OVER' || !r.winner) return;
    const winTs = r.lastEvent?.timestamp ?? Date.now();
    if (recordedWinTsRef.current === winTs) return;
    recordedWinTsRef.current = winTs;
    setConfirmForfeit(false);

    const opponentSeat = r.yourSeat === 'light' ? 'dark' : 'light';
    const nextStats = saveMatchResult({
      mode: 'online',
      rules: r.rules,
      difficulty: 'online',
      winner: r.winner,
      humanSeat: r.yourSeat,
      opponentName: r.players[opponentSeat]?.name,
      turns: r.turnCount,
      playerCaptures: r.captures[r.yourSeat],
      aiCaptures: r.captures[opponentSeat],
      playerRosettes: r.rosettesHit[r.yourSeat],
    });
    onOnlineMatchRecorded?.(nextStats);
  }, [mp.room, onOnlineMatchRecorded]);

  // Flash reaction emotes
  useEffect(() => {
    if (!mp.lastEmote) return;
    setEmoteNotice(`${mp.lastEmote.from}: ${mp.lastEmote.text}`);
    const id = window.setTimeout(() => setEmoteNotice(null), 3200);
    return () => window.clearTimeout(id);
  }, [mp.lastEmote]);

  const copyText = async (text: string, type: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      window.setTimeout(() => setCopiedType(null), 1800);
    } catch {
      // clipboard blocked fallback ignored
    }
  };

  const inviteUrl = (code: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set('room', code);
    return url.toString();
  };

  // Pre-match Lobby UI
  if (!mp.room) {
    return (
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="rounded-2xl bg-[#1A1613] border border-[#312A24] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#F1EAE0]">Online Multiplayer</h2>
              <p className="text-xs sm:text-sm text-[#B4A796] mt-1">
                Match automatically via Quick Match or share a private invite link. Server-verified dice keep every roll fair, with optional direct peer reactions.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenRules}
              className="text-xs font-medium text-[#ECC36B] hover:underline cursor-pointer whitespace-nowrap"
            >
              Rules: {rules.shortName}
            </button>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="online-display-name" className="text-xs font-medium text-[#C9BEAB]">
              Your display name
            </label>
            <input
              id="online-display-name"
              type="text"
              maxLength={18}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Gilgamesh"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#14110F] border border-[#3B322A] text-sm text-[#F1EAE0] placeholder:text-[#7D7265] focus-visible:outline-2 focus-visible:outline-[#D4A446]"
            />
          </div>

          {mp.errorMsg && (
            <div
              role="alert"
              className="rounded-xl bg-[#B83B2C]/20 border border-[#B83B2C]/60 px-3.5 py-2.5 text-xs text-[#F2B5AE] flex items-center justify-between gap-3"
            >
              <span>{mp.errorMsg}</span>
              <button type="button" onClick={mp.clearError} className="text-xs underline cursor-pointer shrink-0">
                Dismiss
              </button>
            </div>
          )}

          {mp.inQueue ? (
            <div className="rounded-xl bg-[#241E1A] border border-[#D4A446]/60 p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="space-y-1 text-center sm:text-left">
                <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#ECC36B]">
                  <Radio className="w-4 h-4 animate-pulse" aria-hidden="true" />
                  <span>Searching for an opponent...</span>
                </div>
                <p className="text-xs text-[#B4A796]">
                  Matching {rules.shortName} players ({mp.queueCount} in queue)
                </p>
              </div>
              <button
                type="button"
                onClick={mp.leaveQueue}
                className="min-h-[42px] px-4 rounded-xl bg-[#2A231E] border border-[#4A3F35] text-xs font-semibold text-[#EDE4D3] hover:bg-[#3A312A] cursor-pointer whitespace-nowrap"
              >
                Cancel Search
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
              <div className="rounded-xl bg-[#14110F] border border-[#312A24] p-4 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#F1EAE0]">
                    <Users className="w-4 h-4 text-[#D4A446]" aria-hidden="true" />
                    <span>Quick Match</span>
                  </div>
                  <p className="text-xs text-[#9C9080] mt-1 leading-relaxed">
                    Get paired live with another player waiting in the queue using {rules.shortName} rules.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => mp.joinQuickQueue(effectiveName, rules)}
                  className="w-full min-h-[44px] rounded-xl bg-[#D4A446] text-[#14110F] text-sm font-semibold hover:bg-[#ECC36B] transition-colors cursor-pointer"
                >
                  Find Match
                </button>
              </div>

              <div className="rounded-xl bg-[#14110F] border border-[#312A24] p-4 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#F1EAE0]">
                    <Link2 className="w-4 h-4 text-[#3470BA]" aria-hidden="true" />
                    <span>Private Room</span>
                  </div>
                  <p className="text-xs text-[#9C9080] mt-1 leading-relaxed">
                    Generate a 6-character code or 1-tap invite link to challenge a friend anywhere.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => mp.createRoom(effectiveName, rules)}
                  className="w-full min-h-[44px] rounded-xl bg-[#1E4D8C] text-white text-sm font-semibold hover:bg-[#2A62AD] transition-colors cursor-pointer"
                >
                  Create Room
                </button>
              </div>
            </div>
          )}

          {/* Join by code */}
          {!mp.inQueue && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (joinCode.trim().length >= 4) mp.joinRoom(joinCode, effectiveName);
              }}
              className="pt-4 border-t border-[#2B241E] flex flex-col sm:flex-row gap-2.5"
            >
              <label htmlFor="online-room-code" className="visually-hidden">
                Room code
              </label>
              <input
                id="online-room-code"
                type="text"
                maxLength={8}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                placeholder="Enter room code (e.g. UR7K4M)"
                className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#14110F] border border-[#3B322A] font-mono text-sm tracking-widest uppercase text-[#F1EAE0] placeholder:tracking-normal placeholder:font-sans placeholder:text-[#7D7265] focus-visible:outline-2 focus-visible:outline-[#D4A446]"
              />
              <button
                type="submit"
                disabled={joinCode.trim().length < 4}
                className="min-h-[44px] px-5 rounded-xl bg-[#2A231E] border border-[#4A3F35] text-sm font-semibold text-[#F1EAE0] hover:border-[#D4A446] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
              >
                Join Room
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  // Active Online Room / Match UI
  const room = mp.room;
  const isMyTurn = room.currentPlayer === room.yourSeat;
  const canRoll = isMyTurn && room.phase === 'READY_TO_ROLL' && mp.wsConnected;
  const opponentSeat = room.yourSeat === 'light' ? 'dark' : 'light';
  const myMeta = room.players[room.yourSeat];
  const oppMeta = room.players[opponentSeat];
  const isMatchActive = room.phase === 'READY_TO_ROLL' || room.phase === 'SELECT_MOVE';

  const labels = {
    light: room.players.light?.name ?? 'Waiting...',
    dark: room.players.dark?.name ?? 'Waiting...',
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7 items-start">
      <div className={`lg:col-span-8 flex flex-col ${isMobileFit ? 'gap-1.5 sm:gap-3' : 'gap-3'}`}>
        {/* Room top info bar (hidden in mobile Fit Screen view to maximize board area) */}
        {!isMobileFit && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#B4A796]">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono font-semibold text-[#ECC36B]">Room {room.code}</span>
            <button
              type="button"
              onClick={() => copyText(room.code, 'code')}
              className="inline-flex items-center gap-1 text-[#C9BEAB] hover:text-[#F1EAE0] cursor-pointer"
            >
              {copiedType === 'code' ? (
                <Check className="w-3.5 h-3.5 text-[#ECC36B]" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{copiedType === 'code' ? 'Copied' : 'Code'}</span>
            </button>
            <button
              type="button"
              onClick={() => copyText(inviteUrl(room.code), 'link')}
              className="inline-flex items-center gap-1 text-[#C9BEAB] hover:text-[#F1EAE0] cursor-pointer"
            >
              {copiedType === 'link' ? (
                <Check className="w-3.5 h-3.5 text-[#ECC36B]" aria-hidden="true" />
              ) : (
                <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{copiedType === 'link' ? 'Link copied' : 'Invite link'}</span>
            </button>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <Wifi
                className={`w-3.5 h-3.5 ${mp.wsConnected ? 'text-[#3470BA]' : 'text-[#D45544]'}`}
                aria-hidden="true"
              />
              <span>
                {mp.transport === 'p2p'
                  ? 'Live + P2P'
                  : mp.transport === 'relay'
                  ? 'Live Server'
                  : 'Reconnecting'}
              </span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">Turn {room.turnCount}</span>
          </div>

          <div className="flex items-center gap-1.5">
            {isMatchActive &&
              (confirmForfeit ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmForfeit(false);
                      mp.forfeitMatch();
                    }}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#B83B2C] text-white text-xs font-semibold hover:bg-[#D45544] cursor-pointer"
                  >
                    Confirm Resign
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmForfeit(false)}
                    className="min-h-[34px] px-2 py-1 rounded-lg bg-[#2A231E] text-[#C9BEAB] text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmForfeit(true)}
                  className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-lg bg-[#1E1916] border border-[#312A24] text-xs text-[#C9BEAB] hover:text-[#E38578] cursor-pointer"
                >
                  <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Resign</span>
                </button>
              ))}

            <button
              type="button"
              onClick={mp.leaveRoom}
              className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 py-1 rounded-lg bg-[#1E1916] border border-[#312A24] text-xs text-[#C9BEAB] hover:text-[#E38578] cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Leave</span>
            </button>
          </div>
        </div>
        )}

        {/* Waiting banner if private room has only 1 player */}
        {room.phase === 'WAITING' && (
          <div className="rounded-xl bg-[#241E1A] border border-[#D4A446]/60 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm text-[#F1EAE0]">
              Share code{' '}
              <span className="font-mono font-bold text-[#ECC36B] tracking-widest mx-1">{room.code}</span>{' '}
              or send the invite link to start.
            </div>
            <button
              type="button"
              onClick={() => copyText(inviteUrl(room.code), 'link')}
              className="min-h-[36px] px-3 rounded-lg bg-[#D4A446] text-[#14110F] text-xs font-semibold hover:bg-[#ECC36B] cursor-pointer"
            >
              {copiedType === 'link' ? 'Link Copied!' : 'Copy Invite Link'}
            </button>
          </div>
        )}

        {/* Opponent disconnect notice */}
        {isMatchActive && oppMeta && !oppMeta.connected && (
          <div
            role="status"
            className="rounded-xl bg-[#B83B2C]/15 border border-[#B83B2C]/50 px-3.5 py-2 text-xs text-[#F2B5AE]"
          >
            {oppMeta.name} disconnected. Their seat is reserved for 2 minutes so they can reconnect.
          </div>
        )}

        {emoteNotice && (
          <div className="rounded-lg bg-[#1E4D8C]/40 border border-[#3470BA]/50 px-3 py-1.5 text-xs text-[#EDE4D3] animate-sheet-up">
            {emoteNotice}
          </div>
        )}

        <UrBoard
          pieces={room.pieces}
          piecesPerPlayer={room.rules.piecesPerPlayer}
          currentPlayer={room.currentPlayer}
          activeControlPlayer={room.yourSeat}
          playerLabels={labels}
          flipped={room.yourSeat === 'dark'}
          legalMoves={room.legalMoves}
          interactive={isMyTurn && room.phase === 'SELECT_MOVE' && mp.wsConnected}
          onSelectMove={mp.makeMove}
          lastMove={room.lastMove}
          lastEvent={room.lastEvent}
          orientationOverride={orientation}
          onToggleOrientation={() =>
            setOrientation((o) => (o === 'horizontal' ? 'vertical' : 'horizontal'))
          }
          mobileZoom={mobileZoom}
          onToggleMobileZoom={onToggleMobileZoom}
          mobileFitAction={<PWAInstallButton variant="boardBar" showMobileFallback />}
        />

        {/* Dice & Action bar */}
        {isMobileFit ? (
          <div className="rounded-xl bg-[#1E1916] border border-[#362E27] px-2.5 py-2 flex flex-col gap-1.5">
            <p
              role="status"
              aria-live="polite"
              className="text-[11px] text-[#D6CBB9] text-center leading-tight truncate"
            >
              {room.statusMessage}
            </p>
            <div className="flex items-center justify-between gap-2">
              <TetrahedralDice
                faces={room.diceFaces}
                rolling={diceAnimating}
                zeroCountsAsFour={room.rules.zeroCountsAsFour}
                rawRoll={room.rawRoll}
                effectiveRoll={room.effectiveRoll}
                compact
              />
              {room.phase === 'GAME_OVER' ? (
                <button
                  type="button"
                  disabled={Boolean(myMeta?.wantsRematch)}
                  onClick={mp.requestRematch}
                  className="min-h-[42px] px-4 rounded-xl bg-[#D4A446] text-[#14110F] text-xs font-semibold hover:bg-[#ECC36B] disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {myMeta?.wantsRematch ? 'Waiting...' : 'Rematch'}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!canRoll}
                  onClick={mp.rollDice}
                  className={`min-h-[42px] px-4 rounded-xl inline-flex items-center justify-center gap-1.5 font-semibold text-xs whitespace-nowrap shrink-0 ${
                    canRoll
                      ? 'bg-[#D4A446] text-[#14110F] hover:bg-[#ECC36B] cursor-pointer'
                      : 'bg-[#2A231E] text-[#8E8274] border border-[#3B322A] cursor-not-allowed'
                  }`}
                >
                  <Dices className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {!mp.wsConnected
                      ? 'Offline'
                      : room.phase === 'WAITING'
                      ? 'Waiting...'
                      : !isMyTurn
                      ? `${oppMeta?.name ?? 'Opp'}’s Turn`
                      : room.phase === 'SELECT_MOVE'
                      ? 'Move'
                      : 'Roll Dice'}
                  </span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-2xl bg-[#1E1916] border border-[#362E27] p-3.5 sm:p-4 flex flex-col sm:flex-row items-center justify-between gap-3.5">
            <div className="flex flex-col items-center sm:items-start gap-2 w-full sm:w-auto">
              <TetrahedralDice
                faces={room.diceFaces}
                rolling={diceAnimating}
                zeroCountsAsFour={room.rules.zeroCountsAsFour}
                rawRoll={room.rawRoll}
                effectiveRoll={room.effectiveRoll}
              />
              <p
                role="status"
                aria-live="polite"
                className="text-xs sm:text-sm text-[#D6CBB9] text-center sm:text-left"
              >
                {room.statusMessage}
              </p>
            </div>

            {room.phase === 'GAME_OVER' ? (
              <button
                type="button"
                disabled={Boolean(myMeta?.wantsRematch)}
                onClick={mp.requestRematch}
                className="w-full sm:w-auto min-h-[48px] px-6 rounded-xl bg-[#D4A446] text-[#14110F] text-sm font-semibold hover:bg-[#ECC36B] disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                {myMeta?.wantsRematch ? 'Waiting for opponent...' : 'Request Rematch'}
              </button>
            ) : (
              <button
                type="button"
                disabled={!canRoll}
                onClick={mp.rollDice}
                className={`w-full sm:w-auto min-h-[48px] px-6 rounded-xl inline-flex items-center justify-center gap-2 font-semibold text-sm whitespace-nowrap ${
                  canRoll
                    ? 'bg-[#D4A446] text-[#14110F] hover:bg-[#ECC36B] cursor-pointer'
                    : 'bg-[#2A231E] text-[#8E8274] border border-[#3B322A] cursor-not-allowed'
                }`}
              >
                <Dices className="w-4 h-4" aria-hidden="true" />
                <span>
                  {!mp.wsConnected
                    ? 'Reconnecting...'
                    : room.phase === 'WAITING'
                    ? 'Waiting...'
                    : !isMyTurn
                    ? `${oppMeta?.name ?? 'Opponent'}’s Turn`
                    : room.phase === 'SELECT_MOVE'
                    ? 'Choose a Move'
                    : 'Roll Dice'}
                </span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Right sidebar: connection details, reactions, move log */}
      <aside className="lg:col-span-4 flex flex-col gap-4">
        <div className="rounded-2xl bg-[#1A1613] border border-[#312A24] p-4 space-y-3">
          <h3 className="font-display text-sm font-semibold text-[#F1EAE0]">Players</h3>
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#F1EAE0] font-medium">
                {myMeta?.name ?? 'You'} ({room.yourSeat === 'light' ? 'Ivory' : 'Lapis'}) · You
              </span>
              <span className={mp.wsConnected ? 'text-[#ECC36B]' : 'text-[#D45544]'}>
                {mp.wsConnected ? 'Online' : 'Reconnecting'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#C9BEAB]">
                {oppMeta
                  ? `${oppMeta.name} (${opponentSeat === 'light' ? 'Ivory' : 'Lapis'})`
                  : 'Waiting for opponent'}
              </span>
              <span className={oppMeta?.connected ? 'text-[#3470BA]' : 'text-[#7D7265]'}>
                {oppMeta ? (oppMeta.connected ? 'Online' : 'Offline') : '—'}
              </span>
            </div>
          </div>
        </div>

        {oppMeta && mp.wsConnected && (
          <div className="rounded-2xl bg-[#1A1613] border border-[#312A24] p-4 space-y-2.5">
            <div className="text-xs font-medium text-[#B4A796]">Quick Reactions</div>
            <div className="flex flex-wrap gap-1.5">
              {EMOTES.map((emote) => (
                <button
                  key={emote}
                  type="button"
                  onClick={() => mp.sendEmote(emote)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#241E1A] border border-[#3B322A] text-xs text-[#EDE4D3] hover:border-[#D4A446] cursor-pointer"
                >
                  {emote}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-2xl bg-[#1A1613] border border-[#312A24] p-4 space-y-2">
          <h3 className="font-display text-sm font-semibold text-[#F1EAE0]">Match Log</h3>
          {room.moveLog.length === 0 ? (
            <p className="text-xs text-[#8E8274]">Waiting for the opening roll.</p>
          ) : (
            <ul className="space-y-1.5 max-h-[210px] overflow-y-auto text-xs">
              {room.moveLog.map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-start justify-between gap-2 py-1 border-b border-[#29221D] last:border-b-0"
                >
                  <span className="text-[#D6CBB9] leading-snug">{entry.description}</span>
                  <span className="font-mono text-[11px] text-[#7D7265] shrink-0">T{entry.turn}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
};
