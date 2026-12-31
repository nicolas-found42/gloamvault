#include "orders.hpp"
#include <iostream>
using namespace gv;
static void require(bool ok, const char *name) {
    if (!ok)
        throw std::runtime_error(name);
}
int main(int argc, char **argv) {
    if (argc != 2)
        return 2;
    std::ifstream geometry(argv[1]);
    Court c(geometry);
    for (V p : c.way)
        require((unproject(project(p)) - p).len() < 1e-9, "inverse projection");
    for (auto ring : c.solids) {
        V center{};
        for (auto point : ring)
            center = center + point * (1. / ring.size());
        require(!c.line({}, center), "blocked strike");
    }
    Vigil m;
    Orders order;
    auto advance = [&](Input in = {}) {
        order.apply(in, m, c);
        m.step(c, in);
        require(c.safe(m.h.pos, m.h.radius) && c.safe(m.e.pos, m.e.radius), "collision");
    };
    order.press(Orders::Walk, unproject({1210, 540}));
    order.release();
    for (int i = 0; i < 100; i++)
        advance();
    require((project(m.h.pos) - V{1210, 540}).len() < 3, "walk click");
    m = {};
    order.press(Orders::Stand, {-1, 0});
    for (int i = 0; i < 100; i++)
        advance();
    require(m.h.pos.len() == 0 && direction(m.h.yaw) == 6 && m.e.hp == 3, "stand ground");
    order.release();
    for (int i = 0; i < 60; i++)
        advance();
    require(m.h.free(), "held attack release");
    m = {};
    order.press(Orders::Hunt, m.e.pos);
    order.release();
    int swings = 0;
    for (int i = 0; i < 235; i++) {
        advance();
        swings += m.events.find("swing-hero") != std::string::npos;
    }
    require(swings == 1, "click should approach and swing once");
    m = {};
    order.press(Orders::Hunt, m.e.pos);
    advance();
    Input cancel;
    cancel.move = {-1, 0};
    advance(cancel);
    require(order.kind == Orders::None, "manual direction cancels hunt");
    m = {};
    order.press(Orders::Altar, c.altar);
    advance();
    require(!m.lit, "early interaction");
    order.clear();
    int won = 0, dead = 0, missed = 0, blocked = 0, warded = 0;
    for (int seed = 1; seed <= 100; seed++) {
        m = {};
        m.combat.dice = devilution::DiabloGenerator(seed);
        m.combat.mantle = seed % 2;
        order.press(Orders::Hunt, m.e.pos);
        for (int i = 0; i < 1000 && !m.won && !m.lost; i++) {
            Input in;
            in.cast = m.awake && m.h.free() && i > 100;
            advance(in);
            missed += m.events.contains("miss-");
            blocked += m.events.contains("block-hero");
            warded += m.events.contains("ward-break");
        }
        require(m.won || m.lost, "unterminated fight");
        if (m.lost)
            dead++;
        else {
            won++;
            order.press(Orders::Altar, c.altar);
            order.release();
            for (int i = 0; i < 450 && !m.lit; i++)
                advance();
            require(m.lit, "restore after pursuit");
        }
        order.clear();
    }
    require(won && missed && blocked && warded, "combat resolution coverage");
    std::cout << "100 continuous pointer duels, won " << won << ", lost " << dead << ", misses " << missed
              << ", blocks " << blocked << ", wards consumed " << warded << "\n";
}
