#pragma once
#include "vigil.hpp"
namespace gv {
// Pointer commands have a destination, not a new attack on every render.
// Releasing a click retains its initial order. Only a held press can repeat it.
struct Orders {
    enum Kind { None, Walk, Hunt, Stand, Altar } kind = None;
    V destination;
    bool held = false, initial = false;
    std::optional<V> waypoint;
    double reroute = 0;
    void clear() { *this = {}; }
    void press(Kind what, V point) {
        clear();
        kind = what;
        destination = point;
        held = initial = true;
    }
    void release() {
        held = false;
        if (!initial)
            clear();
    }
    void update(V position) {
        if (!held || (kind != Walk && kind != Stand))
            return;
        if ((position - destination).len() > .15)
            waypoint.reset();
        destination = position;
    }
    void apply(Input &input, const Vigil &m, const Court &court) {
        if (kind == None)
            return;
        if (!m.h.hp || input.move.len() > .03 || input.attack || input.dodge || input.use ||
            (kind == Hunt && !m.e.hp)) {
            clear();
            return;
        }
        if (!m.h.free() || m.pending != Vigil::None)
            return;
        const V goal = kind == Hunt ? m.e.pos : kind == Altar ? court.altar : destination;
        const V delta = goal - m.h.pos;
        if (kind == Stand || (kind == Hunt && m.h.adjacent(court, m.e))) {
            input.attack = true;
            input.aim = delta.len() < .001 ? m.h.yaw : delta.yaw();
            initial = false;
            if (!held)
                clear();
            return;
        }
        if (kind == Altar && delta.len() <= .55) {
            input.use = true;
            clear();
            return;
        }
        if (delta.len() < .025) {
            if (!held)
                clear();
            return;
        }
        if (!waypoint || m.time >= reroute || (*waypoint - m.h.pos).len() < .035) {
            waypoint = court.route(m.h.pos, goal, m.h.radius);
            reroute = m.time + .1;
            if (!waypoint) {
                clear();
                return;
            }
        }
        V step = *waypoint - m.h.pos;
        if (step.len() < .01) {
            clear();
            return;
        }
        input.move = step.unit() * std::min(1., step.len() / tick);
    }
};
} // namespace gv
