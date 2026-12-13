import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useGameLogic } from './useGameLogic';
import { createMockGameState } from '@/data/mockGame';
import { createDeck } from '@/data/spellCards';
import type { DivinityId } from '@/types/game';

vi.mock('sonner', () => ({ toast: { info: vi.fn(), error: vi.fn(), warning: vi.fn(), success: vi.fn(), dismiss: vi.fn() } }));

function setup(god: DivinityId, code: string, reaction?: string, second = false) {
  const { result } = renderHook(() => useGameLogic({ sessionId: 'test', localPlayerId: 'player-0' }));
  const state = createMockGameState(2, [god, 'diane']);
  state.players[0].ether = 100;
  if (second) {
    const first = state.players[0].mortals.find(m => m.code !== code)!;
    first.isMetamorphosed = true;
    state.players[0].metamorphosedCount = 1;
    state.players[0].metamorphosesThisTurn = 1;
    state.players[0].maxMetamorphosesThisTurn = 2;
  }
  // MIN-08 needs a metamorphosed enemy to remove.
  state.players[1].mortals[0].isMetamorphosed = true;
  state.players[1].metamorphosedCount = 1;
  state.players[1].ether = 100;
  if (reaction) state.players[1].reactions = [createDeck().find(c => c.name === reaction)!];
  act(() => result.current.setGameState(state));
  const mortal = state.players[0].mortals.find(m => m.code === code)!;
  return { result, mortal, state };
}

describe('flip effects after metamorphosis', () => {
  it('opens the Aigle effect after confirmation, even when React defers the state updater', () => {
    const { result, mortal } = setup('neptune', 'NEP-08');
    act(() => result.current.requestMetamorphoseMortal(mortal.id));
    act(() => {
      result.current.setGameState(prev => ({ ...prev! }));
      result.current.confirmMetamorphose(false);
    });
    expect(result.current.gameState!.players[0].mortals.find(m => m.id === mortal.id)!.isMetamorphosed).toBe(true);
    expect(result.current.pendingEffect).toMatchObject({ sourceMortalCode: 'NEP-08', etherDestroy: 4 });
  });

  it.each([['neptune', 'NEP-08', false], ['minerve', 'MIN-08', true]] as const)(
    'resolves %s %s once after the opponent passes (second=%s)', (god, code, second) => {
      const { result, mortal } = setup(god, code, 'Parade', second);
      act(() => {
        result.current.setGameState(prev => ({ ...prev! }));
        result.current.handleMortalClick(mortal.id, true, 'metamorphosing');
      });
      expect(result.current.reactionWindow).not.toBeNull();
      expect(result.current.pendingEffect).toBeNull();
      act(() => result.current.handleReactionPass('player-1'));
      expect(result.current.reactionWindow).toBeNull();
      expect(result.current.pendingEffect).toMatchObject({ sourceMortalCode: code });
      const effectId = result.current.pendingEffect!.effectId;
      act(() => result.current.setGameState(prev => ({ ...prev! })));
      expect(result.current.pendingEffect!.effectId).toBe(effectId);
    },
  );

  it('does not offer the second MIN-08 flip when remote Parade cancels it', () => {
    const { result, mortal } = setup('minerve', 'MIN-08', 'Parade', true);
    act(() => result.current.handleMortalClick(mortal.id, true, 'metamorphosing'));
    expect(result.current.reactionWindow).not.toBeNull();
    // A remote client supplies the resolved window, without calling the local reaction handler.
    act(() => result.current.setGameState(prev => ({
      ...prev!, reactionWindow: { ...prev!.reactionWindow!, phase: 'resolved', responses: [{ playerId: 'player-1', cardName: 'Parade', cardId: 'remote', passed: false }] },
    })));
    expect(result.current.pendingEffect).toBeNull();
    expect(result.current.reactionWindow).toBeNull();
    expect(result.current.gameState!.players[0].mortals.find(m => m.id === mortal.id)!.isMetamorphosed).toBe(true);
  });
});