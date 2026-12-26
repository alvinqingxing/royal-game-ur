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

function readSavedSession(): { code: string; token: string } | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { code?: string; token?: string };
    if (parsed.code && parsed.token) {
      return { code: parsed.code, token: parsed.token };
    }
  } catch {
    // ignore
  }
  return null;
}

export function useMultiplayer() {
  const [wsConnected, setWsConnected] = useState(false);
  const [transport, setTransport] = useState<ConnectionTransport>('disconnected');
  const [inQueue, setInQueue] = useState(false);
  const [queueCount, setQueueCount] = useState(0);
  const [room, setRoom] = useState<OnlineRoomState | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastEmote, setLastEmote] = useState<{ from: string; text: string; id: number } | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const wsPathRef = useRef<string | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dcRef = useRef<RTCDataChannel | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const connectTimeoutRef = useRef<number | null>(null);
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

  const closeSocket = useCallback(() => {
    clearConnectTimeout();
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.onopen = null;
      wsRef.current.onmessage = null;
      wsRef.current.onclose = null;
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    wsPathRef.current = null;
    setWsConnected(false);
  }, [clearConnectTimeout]);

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

  const openEndpoint = useCallback(
    (wsPath: string, initialPayload: Record<string, unknown>) => {
      setErrorMsg(null);

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setTransport('disconnected');
        setErrorMsg('You are offline. Online multiplayer requires an internet connection.');
        return;
      }

      closeSocket();

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}${wsPath}`;
      setTransport('connecting');
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;
      wsPathRef.current = wsPath;

      let opened = false;
      connectTimeoutRef.current = window.setTimeout(() => {
        if (!mountedRef.current || wsRef.current !== ws) return;
        if (ws.readyState !== WebSocket.OPEN) {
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
        opened = true;
        clearConnectTimeout();
        if (!mountedRef.current || wsRef.current !== ws) return;
        setWsConnected(true);
        setTransport(dcRef.current?.readyState === 'open' ? 'p2p' : 'relay');
        setErrorMsg(null);
        ws.send(JSON.stringify(initialPayload));
      };

      ws.onmessage = async (event) => {
        if (!mountedRef.current || wsRef.current !== ws) return;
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
          if (
            message.includes('expired') ||
            message.includes('could not be restored') ||
            message.includes('not found')
          ) {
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

        if (type === 'queue:matched') {
          const code = String(msg.code || '');
          const token = String(msg.token || '');
          if (code && token) {
            setInQueue(false);
            try {
              sessionStorage.setItem(SESSION_KEY, JSON.stringify({ code, token }));
            } catch {
              // ignore
            }
            // Transition directly into the dedicated GameRoom Durable Object
            openEndpoint(`/ws/room/${code}`, { type: 'room:rejoin', code, token });
          }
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
        if (!mountedRef.current || wsRef.current !== ws) return;
        setWsConnected(false);
        setInQueue(false);
        setTransport('disconnected');

        if (!opened) {
          setErrorMsg(
            'Unable to connect to the multiplayer WebSocket server. Please check your connection or try again.',
          );
          return;
        }

        // Auto-rejoin saved room session if disconnected unexpectedly
        const saved = readSavedSession();
        if (saved && reconnectTimerRef.current === null) {
          reconnectTimerRef.current = window.setTimeout(() => {
            reconnectTimerRef.current = null;
            openEndpoint(`/ws/room/${saved.code}`, {
              type: 'room:rejoin',
              code: saved.code,
              token: saved.token,
            });
          }, 2200);
        }
      };
    },
    [clearConnectTimeout, closeSocket, ensurePeerConnection, flushPendingIce, initiateP2P, sendWs],
  );

  // Attempt automatic session restore on mount if a room session was active
  useEffect(() => {
    mountedRef.current = true;
    const saved = readSavedSession();
    if (saved) {
      openEndpoint(`/ws/room/${saved.code}`, {
        type: 'room:rejoin',
        code: saved.code,
        token: saved.token,
      });
    }
    return () => {
      mountedRef.current = false;
      closePeerConnection();
      closeSocket();
    };
  }, [closePeerConnection, closeSocket, openEndpoint]);

  const createRoom = (name: string, rules: RulesConfig) => {
    closePeerConnection();
    openEndpoint('/ws/room/new', { type: 'room:create', name, rules });
  };

  const joinRoom = (code: string, name: string) => {
    const cleanCode = code.trim().toUpperCase();
    closePeerConnection();
    openEndpoint(`/ws/room/${cleanCode}`, { type: 'room:join', code: cleanCode, name });
  };

  const joinQuickQueue = (name: string, rules: RulesConfig) => {
    closePeerConnection();
    openEndpoint('/ws/queue', { type: 'queue:join', name, rules });
  };

  const leaveQueue = () => {
    sendWs({ type: 'queue:leave' });
    setInQueue(false);
    closeSocket();
    setTransport('disconnected');
  };

  const leaveRoom = () => {
    sendWs({ type: 'room:leave' });
    sessionStorage.removeItem(SESSION_KEY);
    closePeerConnection();
    closeSocket();
    setRoom(null);
    setTransport('disconnected');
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
