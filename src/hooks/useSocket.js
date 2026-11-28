import { useEffect } from 'react';
import { useSocketContext } from '../context/SocketContext';
import { useGameState } from '../context/GameContext';

export function useSocket({ onPoll } = {}) {
  const { connected, transportMode, on, off } = useSocketContext();
  const { reconnectTick } = useGameState();

  useEffect(() => {
    if (reconnectTick > 0 && typeof onPoll === 'function') {
      onPoll();
    }
  }, [reconnectTick, onPoll]);

  return {
    connected,
    transportMode,
    subscribe: on,
    on,
    off,
  };
}
