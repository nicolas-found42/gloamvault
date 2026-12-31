#pragma once
// Modified by Gloamvault, based on DevilutionX cc73da31 player.h,
// PlrHitMonst and MonsterAttackPlayer. See engine/LICENSE.md.
// Ratings and one-flame damage are specific to the Broken Vigil.
#include "engine/engine/random.hpp"
#include <algorithm>
namespace gv {
struct Fighter {
    int level, dexterity, baseAccuracy, bonusAccuracy, armor, pierce, baseBlock;
    int defense() const { return armor + dexterity / 5; }
    int meleeAgainst(const Fighter &other) const {
        return std::clamp(baseAccuracy + level + dexterity / 2 + bonusAccuracy + pierce - other.defense(), 5,
                          95);
    }
    int monsterAgainst(const Fighter &other) const {
        return std::max(15, baseAccuracy + 2 * (level - other.level) + 30 - other.defense());
    }
    int blockAgainst(const Fighter &other) const {
        return std::clamp(dexterity + baseBlock + 2 * (level - other.level), 0, 100);
    }
};
struct Combat {
    devilution::DiabloGenerator dice{1};
    bool mantle = false;
    Fighter keeper() const { return {1, 20, 70, mantle ? 5 : 11, mantle ? 22 : 8, 0, 5}; }
    Fighter revenant{1, 0, 59, 0, 6, 0, 0};
    bool succeeds(int chance) { return dice.generateRnd(100) < chance; }
    double wardEnd = 0, ready = 0;
    enum Result { Miss, Block, Absorb, Hit };
    Result resolve(bool defending, bool canBlock, double time) {
        const auto k = keeper();
        if (!defending)
            return succeeds(k.meleeAgainst(revenant)) ? Hit : Miss;
        bool hit = succeeds(revenant.monsterAgainst(k));
        bool block = mantle && canBlock && succeeds(k.blockAgainst(revenant));
        if (!hit)
            return Miss;
        if (block)
            return Block;
        if (wardEnd > time) {
            wardEnd = 0;
            return Absorb;
        }
        return Hit;
    }
};
} // namespace gv
