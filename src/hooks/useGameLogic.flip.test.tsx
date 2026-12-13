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
  it.each(['CER-05', 'CER-09'])('delivers %s after confirmation and a passed reaction', code => {
    const { result, mortal } = setup('ceres', code, 'Parade');
    act(() => result.current.requestMetamorphoseMortal(mortal.id));
    act(() => result.current.confirmMetamorphose(false));
    expect(result.current.pendingEffect).toBeNull();
    expect(result.current.gameState!.pendingMetamorphoseEffect).toMatchObject({ sourceMortalCode: code });
    act(() => result.current.handleReactionPass('player-1'));
    expect(result.current.pendingEffect).toMatchObject({ sourceMortalCode: code });
    if (code === 'CER-09') {
      act(() => result.current.resolveSelectGod('player-1'));
      expect(result.current.gameState!.players[1].cannotDraw).toBe(true);
    } else {
      act(() => result.current.setGameState(prev => ({ ...prev!, players: prev!.players.map((p, i) => i === 1 ? { ...p, hand: createDeck().slice(0, 2) } : p) })));
      const before = result.current.gameState!.players[0].ether;
      act(() => result.current.resolvePayMultipleEnemyDiscard(1));
      expect(result.current.gameState!.players[0].ether).toBe(before - 3);
      expect(result.current.gameState!.players[1].hand).toHaveLength(1);
    }
    expect(result.current.pendingEffect).toBeNull();
  });

  it('keeps a serialized flip when a remote client resolves the reactions', () => {
    const { result, mortal } = setup('ceres', 'CER-09', 'Parade');
    act(() => result.current.handleMortalClick(mortal.id, true, 'metamorphosing'));
    const remote = JSON.parse(JSON.stringify(result.current.gameState!));
    remote.reactionWindow.phase = 'resolved';
    remote.reactionWindow.responses = [{ playerId: 'player-1', passed: true }];
    act(() => result.current.setGameState(remote));
    expect(result.current.pendingEffect).toMatchObject({ sourceMortalCode: 'CER-09' });
    expect(result.current.gameState!.pendingMetamorphoseEffect).toBeNull();
  });

  it('does not metamorphose or deliver a flip if confirmation is declined', () => {
    const { result, mortal } = setup('ceres', 'CER-05');
    act(() => result.current.requestMetamorphoseMortal(mortal.id));
    act(() => result.current.cancelMetamorphose());
    expect(result.current.pendingEffect).toBeNull();
    expect(result.current.gameState!.players[0].ether).toBe(100);
    expect(result.current.gameState!.players[0].mortals.find(m => m.id === mortal.id)!.isMetamorphosed).toBe(false);
  });

  it('cancels the flip and refunds the metamorphosis when Résistance is played', () => {
    const { result, mortal } = setup('ceres', 'CER-09', 'Résistance');
    act(() => result.current.handleMortalClick(mortal.id, true, 'metamorphosing'));
    const card = result.current.gameState!.players[1].reactions[0];
    act(() => result.current.handleReactionActivate('player-1', card.id));
    expect(result.current.pendingEffect).toBeNull();
    expect(result.current.reactionWindow).toBeNull();
    expect(result.current.gameState!.players[0].ether).toBe(100);
    expect(result.current.gameState!.players[0].mortals.find(m => m.id === mortal.id)!.isMetamorphosed).toBe(false);
  });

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