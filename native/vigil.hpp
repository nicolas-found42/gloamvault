#pragma once
#include <algorithm>
#include <array>
#include <cmath>
#include <fstream>
#include <optional>
#include <stdexcept>
#include <string>
#include <vector>
#include <numbers>
#include "combat.hpp"

namespace gv {
constexpr double pi = std::numbers::pi, tick = 1. / 60;
struct V {
    double x = 0, z = 0;
    V operator+(V b) const { return {x + b.x, z + b.z}; }
    V operator-(V b) const { return {x - b.x, z - b.z}; }
    V operator*(double f) const { return {x * f, z * f}; }
    double dot(V b) const { return x * b.x + z * b.z; }
    double len() const { return std::hypot(x, z); }
    V unit() const {
        double l = len();
        return l ? *this * (1 / l) : V{};
    }
    double yaw() const { return atan2(x, z); }
};
inline V project(V p) { return {1130 + 80 * p.x + 70 * p.z, 610 - 40 * p.x + 35 * p.z}; }
inline V unproject(V p) {
    auto d = p - V{1130, 610};
    return {(35 * d.x - 70 * d.z) / 5600, (40 * d.x + 80 * d.z) / 5600};
}
inline int direction(double yaw) { return (int(std::round(yaw * 4 / pi)) + 8) % 8; }
inline V fromScreen(V d) {
    return V{35 * d.x - 70 * d.z, 40 * d.x + 80 * d.z}.unit() * std::min(1., d.len());
}
inline V facing(double angle) { return {sin(angle), cos(angle)}; }
using Ring = std::vector<V>;
struct Court {
    Ring ground, way;
    std::array<Ring, 4> solids;
    V altar{4, -3.857142857142857};
    explicit Court(std::istream &in) {
        auto read = [&](Ring &r) {
            int n;
            if (!(in >> n) || n < 3 || n > 48)
                throw std::runtime_error("Invalid chapel footprint");
            r.resize(n);
            for (auto &p : r)
                if (!(in >> p.x >> p.z))
                    throw std::runtime_error("Incomplete chapel footprint");
        };
        read(ground);
        for (auto &r : solids)
            read(r);
        read(way);
    }
    static bool clear(V p, double rad, const Ring &r, bool wantInside) {
        bool inside = false;
        V b = r.back();
        for (auto a : r) {
            if ((a.z > p.z) != (b.z > p.z) && p.x < (b.x - a.x) * (p.z - a.z) / (b.z - a.z) + a.x)
                inside = !inside;
            V d = b - a, off = p - a;
            V v = off - d * std::clamp(off.dot(d) / d.dot(d), 0., 1.);
            if (v.dot(v) < rad * rad - 1e-10)
                return false;
            b = a;
        }
        return inside == wantInside;
    }
    bool safe(V p, double r) const {
        if (r > .001 && !clear(p, r, ground, true))
            return false;
        for (auto &ring : solids)
            if (!clear(p, r, ring, false))
                return false;
        return true;
    }
    bool line(V a, V b, double r = .001) const {
        int n = std::max(1, int(ceil((b - a).len() / (r == .001 ? .03 : .05))));
        for (int i = 0; i <= n; i++)
            if (!safe(a + (b - a) * (double(i) / n), r))
                return false;
        return true;
    }
    std::optional<V> route(V a, V goal, double r) const {
        if (!safe(goal, r)) {
            double best = INFINITY;
            V q{};
            for (double radius : {.06, .12, .18, .24, .30})
                for (int i = 0; i < 16; i++) {
                    V p = goal + V{cos(i * pi / 8), sin(i * pi / 8)} * radius;
                    double cost = radius + (p - a).len() * .01;
                    if (safe(p, r) && cost < best) {
                        best = cost;
                        q = p;
                    }
                }
            if (!std::isfinite(best))
                return {};
            goal = q;
        }
        if (line(a, goal, r))
            return goal;
        Ring nodes{a, goal};
        for (auto p : way)
            if (safe(p, r))
                nodes.push_back(p);
        std::array<double, 50> cost;
        cost.fill(INFINITY);
        cost[0] = 0;
        std::array<int, 50> prev{}, visited{};
        for (size_t j = 0; j < nodes.size(); j++) {
            int next = -1;
            for (size_t i = 0; i < nodes.size(); i++)
                if (!visited[i] && (next < 0 || cost[i] < cost[next]))
                    next = i;
            if (next < 0 || !std::isfinite(cost[next]))
                break;
            if (next == 1) {
                while (prev[next] > 0)
                    next = prev[next];
                return nodes[next];
            }
            visited[next] = true;
            for (size_t i = 1; i < nodes.size(); i++) {
                double dist = cost[next] + (nodes[next] - nodes[i]).len();
                if (!visited[i] && dist < cost[i] && line(nodes[next], nodes[i], r)) {
                    cost[i] = dist;
                    prev[i] = next;
                }
            }
        }
        return {};
    }
};
struct Body {
    V pos;
    double radius;
    int hp = 3;
    std::string phase = "idle";
    double time = 0, yaw = 0;
    bool hit = false;
    void begin(std::string p) {
        phase = p;
        time = 0;
        hit = false;
    }
    bool free() const { return phase == "idle" || phase == "walk"; }
    bool adjacent(const Court &court, const Body &b) const {
        return (b.pos - pos).len() <= .5 && court.line(pos, b.pos);
    }
    bool strikes(const Court &court, const Body &b) const {
        return adjacent(court, b) && direction((b.pos - pos).yaw()) == direction(yaw);
    }
};
struct Input {
    V move;
    bool attack = false, dodge = false, use = false, light = false, cast = false;
    std::optional<double> aim;
};
struct Vigil {
    Combat combat;
    std::optional<double> queuedAim;
    std::string feedback;
    double feedbackUntil = 0;
    bool feedbackHero = false;
    void announce(std::string text, bool hero) {
        feedback = text;
        feedbackUntil = time + .46;
        feedbackHero = hero;
    }
    Body h{{0, 0}, .16}, e{{2.875, -1.7142857142857142}, .21};
    bool awake = false, won = false, lost = false, lit = false, wide = true;
    bool trackHero = false;
    V evade;
    double time = 0, expires = 0, routeAt = 0;
    std::optional<V> target;
    enum Action { None, Attack, Dodge } pending = None;
    std::string events;
    void emit(const std::string &type) {
        if (!events.empty())
            events += ',';
        events += type;
    }
    void move(const Court &court, Body &b, V d) {
        auto &other = &b == &h ? e : h;
        auto attempt = [&](V p) {
            if (!court.safe(p, b.radius))
                return;
            V v = p - other.pos, old = b.pos - other.pos;
            double gap = b.radius + other.radius;
            if (other.hp && v.dot(v) < gap * gap - 1e-10 &&
                ((p - b.pos).dot(old) < -1e-10 || v.dot(v) <= old.dot(old) + 1e-10))
                return;
            b.pos = p;
        };
        int n = std::max(1, int(ceil(d.len() / (b.radius * .45))));
        for (int i = 0; i < n; i++) {
            attempt({b.pos.x + d.x / n, b.pos.z});
            attempt({b.pos.x, b.pos.z + d.z / n});
        }
    }
    void damage(Body &b) {
        bool hero = &b == &h;
        if (hero && h.phase == "dodge" && h.time >= .035 && h.time <= .34) {
            emit("dodge-hero");
            return;
        }
        const auto result = combat.resolve(hero, h.phase == "idle" || h.phase == "strike", time);
        if (result == Combat::Miss) {
            announce("Miss", hero);
            emit(hero ? "miss-hero" : "miss-enemy");
            return;
        }
        if (result == Combat::Block) {
            announce("Block", true);
            emit("block-hero");
            h.yaw = (e.pos - h.pos).yaw();
            h.begin("block");
            return;
        }
        if (result == Combat::Absorb) {
            announce("Ward", true);
            emit("ward-break");
            return;
        }
        emit(hero ? "hit-hero" : "hit-enemy");
        if (--b.hp == 0) {
            b.begin("fall");
            emit(hero ? "fall-hero" : "fall-enemy");
        } else if (hero || b.free())
            b.begin("hurt");
    }
    void step(const Court &court, Input input) {
        events.clear();
        time += tick;
        h.time += tick;
        e.time += tick;
        if (input.cast && h.hp && h.free() && time >= combat.ready) {
            combat.wardEnd = time + 3.2;
            combat.ready = time + 11;
            emit("ward-hero");
        }
        if (input.light)
            wide = !wide;
        if (input.dodge) {
            pending = Dodge;
            expires = time + .18;
        } else if (input.attack && pending != Dodge) {
            pending = Attack;
            queuedAim = input.aim;
            expires = time + .18;
        }
        if (expires < time)
            pending = None;
        if (!awake && e.hp && h.hp && (h.pos - e.pos).len() <= 2.2 && court.line(h.pos, e.pos)) {
            awake = true;
            emit("awaken-enemy");
        }
        V d = input.move;
        if (d.len() > 1)
            d = d.unit();
        if (h.hp) {
            if (pending == Dodge && (h.free() || (h.phase == "strike" && h.hit && h.time >= .5))) {
                evade = (d.len() < .1 ? h.pos - e.pos : d).unit();
                h.begin("dodge");
                pending = None;
                emit("evade-hero");
            } else if (h.free() && pending == Attack) {
                if (queuedAim)
                    h.yaw = *queuedAim;
                else if (e.hp)
                    h.yaw = (e.pos - h.pos).yaw();
                h.begin("strike");
                pending = None;
                emit("swing-hero");
            } else if (h.free()) {
                if (d.len() > .03) {
                    move(court, h, d * tick);
                    h.yaw = d.yaw();
                    if (h.phase != "walk")
                        h.begin("walk");
                } else {
                    if (h.phase != "idle")
                        h.begin("idle");
                    if (awake && e.hp)
                        h.yaw = (e.pos - h.pos).yaw();
                }
            }
            if (h.phase == "strike") {
                if (!h.hit && h.time >= .31) {
                    h.hit = true;
                    if (e.hp && h.strikes(court, e))
                        damage(e);
                }
                if (h.time >= .72)
                    h.begin("idle");
            } else if (h.phase == "dodge") {
                move(court, h, evade * (2.2 * tick));
                if (h.time >= .42)
                    h.begin("idle");
            } else if ((h.phase == "hurt" && h.time >= .28) || (h.phase == "block" && h.time >= .20))
                h.begin("idle");
        }
        if (e.hp && h.hp && awake) {
            if (e.free()) {
                e.yaw = (h.pos - e.pos).yaw();
                if ((h.pos - e.pos).len() <= .5 && court.line(e.pos, h.pos)) {
                    e.begin("windup");
                    emit("tell-enemy");
                } else {
                    if (trackHero)
                        target = h.pos;
                    if (!target || routeAt <= time || (e.pos - *target).len() < .07 ||
                        court.line(e.pos, h.pos, e.radius)) {
                        target = court.route(e.pos, h.pos, e.radius);
                        trackHero = target && (*target - h.pos).len() == 0;
                        routeAt = time + .24;
                    }
                    if (target)
                        move(court, e, (*target - e.pos).unit() * (.62 * tick));
                    if (e.phase != "walk")
                        e.begin("walk");
                }
            } else if (e.phase == "windup" && e.time >= .62) {
                e.begin("strike");
                emit("swing-enemy");
            } else if (e.phase == "strike") {
                if (!e.hit && e.time >= .10) {
                    e.hit = true;
                    if (e.adjacent(court, h))
                        damage(h);
                }
                if (e.time >= .22)
                    e.begin("recover");
            } else if ((e.phase == "recover" && e.time >= .72) || (e.phase == "hurt" && e.time >= .24))
                e.begin("idle");
        }
        if (!e.hp && e.phase == "fall" && e.time >= 1.35) {
            e.begin("dead");
            won = true;
        }
        if (input.use && won && !lit && (h.pos - court.altar).len() <= .55) {
            lit = wide = true;
            emit("relight-altar");
        }
        if (!h.hp && h.time >= 1.25)
            lost = true;
    }
};
} // namespace gv
