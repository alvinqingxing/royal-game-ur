import { useCallback, useEffect, useRef, useState } from 'react';
import { LastMoveInfo, MoveLogEntry, MoveOption, PlayerId, RulesConfig } from '../game/types';

export interface OnlinePlayerMeta {
  name: string;
  connected: boolean;
  disconnectedAt?: number | null;
  wantsRematch: boolean;
}

export interface OnlineRoomState {
  code: string;
  rules: RulesConfig;
  yourSeat: PlayerId;
  phase: 'WAITING' | 'READY_TO_ROLL' | 'SELECT_MOVE' | 'GAME_OVER';
  pieces: Record<PlayerId, number[]>;
  currentPlayer: PlayerId;
  diceFaces: boolean[];
  rawRoll: number | null;
  effectiveRoll: number | null;
  legalMoves: MoveOption[];
  winner: PlayerId | null;
  statusMessage: string;
  turnCount: number;
  captures: Record<PlayerId, number>;
  rosettesHit: Record<PlayerId, number>;
  lastEvent: {
    type: 'roll' | 'move' | 'capture' | 'rosette' | 'bearOff' | 'skip' | 'win';
    player: PlayerId;
    coord?: { row: number; col: number } | null;
    timestamp: number;
  } | null;
  lastMove: LastMoveInfo | null;
  moveLog: MoveLogEntry[];
  players: Record<PlayerId, OnlinePlayerMeta | null>;
  isInitiator: boolean;
}

export type ConnectionTransport = 'disconnected' | 'connecting' | 'relay' | 'p2p';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

const SESSION_KEY = 'ur_online_session_v1';
const CONNECT_TIMEOUT_MS = 6500;

export function useMultiplayer() {
  const [wsConnected, setWsConnected] = useState(false);
  const [transport, setTransport] = useState<ConnectionTransport>('disconnected');
  const [inQueue, setInQueue] = useState(false);
  const [queueCount, setQueueCount] = useState(0);
  const [room, setRoom] = useState<OnlineRoomState | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastEmote, setLastEmote] = useState<{ from: string; text: string; id: number } | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dcRef = useRef<RTCDataChannel | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const connectTimeoutRef = useRef<number | null>(null);
  const pendingActionRef = useRef<Record<string, unknown> | null>(null);
  const icePendingRef = useRef<RTCIceCandidateInit[]>([]);
  const mountedRef = useRef(true);
  const p2pStartedForCodeRef = useRef<string | null>(null);

  const clearConnectTimeout = useCallback(() => {
    if (connectTimeoutRef.current !== null) {
      window.clearTimeout(connectTimeoutRef.current);
      connectTimeoutRef.current = null;
    }
  }, []);

  const closePeerConnection = useCallback(() => {
    if (dcRef.current) {
      dcRef.current.onopen = null;
      dcRef.current.onmessage = null;
      dcRef.current.onclose = null;
      try {
        dcRef.current.close();
      } catch {
        // ignore
      }
      dcRef.current = null;
    }
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ondatachannel = null;
      pcRef.current.onconnectionstatechange = null;
      try {
        pcRef.current.close();
      } catch {
        // ignore
      }
      pcRef.current = null;
    }
    icePendingRef.current = [];
    p2pStartedForCodeRef.current = null;
  }, []);

  const sendWs = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }, []);

  const attachDataChannel = useCallback((channel: RTCDataChannel) => {
    dcRef.current = channel;
    channel.onopen = () => {
      if (mountedRef.current && wsRef.current?.readyState === WebSocket.OPEN) {
        setTransport('p2p');
      }
    };
    channel.onclose = () => {
      if (mountedRef.current) {
        setTransport(wsRef.current?.readyState === WebSocket.OPEN ? 'relay' : 'disconnected');
      }
    };
    channel.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as { kind?: string; from?: string; text?: string };
        if (msg.kind === 'emote' && typeof msg.text === 'string' && typeof msg.from === 'string') {
          setLastEmote({ from: msg.from.slice(0, 18), text: msg.text.slice(0, 40), id: Date.now() });
        }
      } catch {
        // ignore malformed peer packet
      }
    };
  }, []);

  const ensurePeerConnection = useCallback((): RTCPeerConnection | null => {
    if (typeof RTCPeerConnection === 'undefined') return null;
    if (pcRef.current) return pcRef.current;

    const pc = new RTCPeerConnection(RTC_CONFIG);
    pcRef.current = pc;

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        sendWs({ type: 'rtc:ice', payload: event.candidate.toJSON() });
      }
    };

    pc.ondatachannel = (event) => {
      attachDataChannel(event.channel);
    };

    pc.onconnectionstatechange = () => {
      if (!mountedRef.current) return;
      if (pc.connectionState === 'connected' && wsRef.current?.readyState === WebSocket.OPEN) {
        setTransport('p2p');
      } else if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
        setTransport(wsRef.current?.readyState === WebSocket.OPEN ? 'relay' : 'disconnected');
      }
    };

    return pc;
  }, [attachDataChannel, sendWs]);

  const flushPendingIce = useCallback(async (pc: RTCPeerConnection) => {
    const queue = icePendingRef.current;
    icePendingRef.current = [];
    for (const candidate of queue) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // ignore stale ICE candidate
      }
    }
  }, []);

  const initiateP2P = useCallback(async () => {
    const pc = ensurePeerConnection();
    if (!pc) return;
    try {
      const dc = pc.createDataChannel('ur-peer');
      attachDataChannel(dc);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      sendWs({ type: 'rtc:offer', payload: offer });
    } catch {
      if (wsRef.current?.readyState === WebSocket.OPEN) setTransport('relay');
    }
  }, [ensurePeerConnection, attachDataChannel, sendWs]);

  const connect = useCallback(() => {
    if (
      wsRef.current &&
      (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      pendingActionRef.current = null;
      setTransport('disconnected');
      setErrorMsg('You are offline. Online multiplayer requires an internet connection.');
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    setTransport('connecting');
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    clearConnectTimeout();
    connectTimeoutRef.current = window.setTimeout(() => {
      if (!mountedRef.current) return;
      if (ws.readyState !== WebSocket.OPEN) {
        pendingActionRef.current = null;
        try {
          ws.close();
        } catch {
          // ignore
        }
        setTransport('disconnected');
        setErrorMsg('Unable to reach the multiplayer server. Please try again.');
      }
    }, CONNECT_TIMEOUT_MS);

    ws.onopen = () => {
      clearConnectTimeout();
      if (!mountedRef.current) return;
      setWsConnected(true);
      setTransport(dcRef.current?.readyState === 'open' ? 'p2p' : 'relay');
      setErrorMsg(null);

      // Dispatch any queued lobby action immediately; otherwise attempt session rejoin
      if (pendingActionRef.current) {
        const queued = pendingActionRef.current;
        pendingActionRef.current = null;
        ws.send(JSON.stringify(queued));
        return;
      }

      try {
        const saved = sessionStorage.getItem(SESSION_KEY);
        if (saved) {
          const { code, token } = JSON.parse(saved) as { code?: string; token?: string };
          if (code && token) {
            ws.send(JSON.stringify({ type: 'room:rejoin', code, token }));
          }
        }
      } catch {
        // ignore
      }
    };

    ws.onmessage = async (event) => {
      if (!mountedRef.current) return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(event.data)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'error') {
        const message = typeof msg.message === 'string' ? msg.message : 'Connection issue.';
        setErrorMsg(message);
        if (message.includes('expired') || message.includes('could not be restored')) {
          sessionStorage.removeItem(SESSION_KEY);
        }
        return;
      }

      if (type === 'queue:waiting') {
        setInQueue(true);
        setQueueCount(Number(msg.count) || 1);
        setErrorMsg(null);
        return;
      }

      if (type === 'queue:left') {
        setInQueue(false);
        return;
      }

      if (type === 'match:emote') {
        if (typeof msg.from === 'string' && typeof msg.text === 'string') {
          setLastEmote({ from: msg.from.slice(0, 18), text: msg.text.slice(0, 40), id: Date.now() });
        }
        return;
      }

      if (type === 'room:joined') {
        setInQueue(false);
        setErrorMsg(null);
        const code = String(msg.code || '');
        const token = String(msg.token || '');
        const state = msg.state as OnlineRoomState;
        try {
          sessionStorage.setItem(SESSION_KEY, JSON.stringify({ code, token }));
        } catch {
          // ignore
        }
        setRoom(state);
        if (state.isInitiator && p2pStartedForCodeRef.current !== state.code) {
          p2pStartedForCodeRef.current = state.code;
          void initiateP2P();
        }
        return;
      }

      if (type === 'room:state') {
        const state = msg.state as OnlineRoomState;
        setRoom(state);
        if (state.isInitiator && p2pStartedForCodeRef.current !== state.code) {
          p2pStartedForCodeRef.current = state.code;
          void initiateP2P();
        }
        return;
      }

      // WebRTC P2P signaling handlers
      if (type === 'rtc:offer') {
        const pc = ensurePeerConnection();
        if (!pc) return;
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.payload as RTCSessionDescriptionInit));
          await flushPendingIce(pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          sendWs({ type: 'rtc:answer', payload: answer });
        } catch {
          if (wsRef.current?.readyState === WebSocket.OPEN) setTransport('relay');
        }
        return;
      }

      if (type === 'rtc:answer') {
        const pc = pcRef.current;
        if (!pc) return;
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.payload as RTCSessionDescriptionInit));
          await flushPendingIce(pc);
        } catch {
          if (wsRef.current?.readyState === WebSocket.OPEN) setTransport('relay');
        }
        return;
      }

      if (type === 'rtc:ice') {
        const pc = pcRef.current;
        const candidate = msg.payload as RTCIceCandidateInit;
        if (pc && pc.remoteDescription) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(candidate));
          } catch {
            // ignore
          }
        } else {
          icePendingRef.current.push(candidate);
        }
      }
    };

    ws.onclose = () => {
      clearConnectTimeout();
      if (!mountedRef.current) return;
      setWsConnected(false);
      setInQueue(false);
      // Gameplay requires WebSocket; never report P2P when WS is down
      setTransport('disconnected');
      // Only auto-reconnect if user has an active session saved
      const hasSession = Boolean(sessionStorage.getItem(SESSION_KEY));
      if (hasSession && reconnectTimerRef.current === null) {
        reconnectTimerRef.current = window.setTimeout(() => {
          reconnectTimerRef.current = null;
          connect();
        }, 2500);
      }
    };
  }, [clearConnectTimeout, ensurePeerConnection, flushPendingIce, initiateP2P, sendWs]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearConnectTimeout();
      if (reconnectTimerRef.current !== null) window.clearTimeout(reconnectTimerRef.current);
      pendingActionRef.current = null;
      closePeerConnection();
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [clearConnectTimeout, closePeerConnection]);

  const sendOrQueue = useCallback(
    (payload: Record<string, unknown>) => {
      setErrorMsg(null);
      if (sendWs(payload)) return;
      pendingActionRef.current = payload;
      connect();
    },
    [connect, sendWs],
  );

  const createRoom = (name: string, rules: RulesConfig) => {
    sendOrQueue({ type: 'room:create', name, rules });
  };

  const joinRoom = (code: string, name: string) => {
    sendOrQueue({ type: 'room:join', code: code.trim().toUpperCase(), name });
  };

  const joinQuickQueue = (name: string, rules: RulesConfig) => {
    sendOrQueue({ type: 'queue:join', name, rules });
  };

  const leaveQueue = () => {
    pendingActionRef.current = null;
    sendWs({ type: 'queue:leave' });
    setInQueue(false);
  };

  const leaveRoom = () => {
    pendingActionRef.current = null;
    sendWs({ type: 'room:leave' });
    sessionStorage.removeItem(SESSION_KEY);
    closePeerConnection();
    setRoom(null);
    setTransport(wsRef.current?.readyState === WebSocket.OPEN ? 'relay' : 'disconnected');
  };

  const rollDice = () => sendWs({ type: 'match:roll' });

  const makeMove = (move: MoveOption) =>
    sendWs({ type: 'match:move', fromStep: move.fromStep, toStep: move.toStep });

  const forfeitMatch = () => sendWs({ type: 'match:forfeit' });

  const requestRematch = () => sendWs({ type: 'match:rematch' });

  const sendEmote = (text: string) => {
    if (!room) return false;
    const from = room.players[room.yourSeat]?.name ?? 'Player';
    if (dcRef.current && dcRef.current.readyState === 'open') {
      dcRef.current.send(JSON.stringify({ kind: 'emote', from, text }));
      setLastEmote({ from: 'You', text, id: Date.now() });
      return true;
    }
    if (sendWs({ type: 'match:emote', text })) {
      setLastEmote({ from: 'You', text, id: Date.now() });
      return true;
    }
    return false;
  };

  return {
    connect,
    wsConnected,
    transport,
    inQueue,
    queueCount,
    room,
    errorMsg,
    clearError: () => setErrorMsg(null),
    lastEmote,
    createRoom,
    joinRoom,
    joinQuickQueue,
    leaveQueue,
    leaveRoom,
    rollDice,
    makeMove,
    forfeitMatch,
    requestRematch,
    sendEmote,
  };
}
