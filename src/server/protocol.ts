import type { ClientViewState, PlayerId, WagerMode } from '../engine/types.js';

export type ClientMessage =
  | {
      type: 'CREATE_ROOM';
      playerName: string;
      startingYen: number;
      wagerMode: WagerMode;
    }
  | {
      type: 'JOIN_ROOM';
      roomCode: string;
      playerName: string;
    }
  | {
      type: 'REJOIN_ROOM';
      roomCode: string;
      playerToken: string;
    }
  | {
      type: 'SUBMIT_WAGER';
      wagerYen: number;
    }
  | {
      type: 'PLACE_CARD';
      cardId: string;
    }
  | {
      type: 'SHUFFLE_HAND';
    }
  | {
      type: 'OPEN_CARDS';
    }
  | {
      type: 'ADVANCE_AFTER_REVEAL';
    }
  | {
      type: 'REMATCH';
    };

export type ServerMessage =
  | {
      type: 'ROOM_CREATED';
      roomCode: string;
      playerId: PlayerId;
      playerToken: string;
    }
  | {
      type: 'ROOM_JOINED';
      roomCode: string;
      playerId: PlayerId;
      playerToken: string;
    }
  | {
      type: 'MATCH_STATE';
      state: ClientViewState;
      connected: Record<PlayerId, boolean>;
    }
  | {
      type: 'OPPONENT_STATUS';
      connected: Record<PlayerId, boolean>;
    }
  | {
      type: 'ERROR';
      message: string;
    };
