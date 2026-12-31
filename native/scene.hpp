#pragma once
#include "resources.hpp"
namespace gv {
constexpr SDL_Color ivory{252, 232, 195, 255}, brass{223, 172, 99, 255}, ink{15, 12, 20, 224};
inline SDL_FRect box(double x, double y, double w, double h) {
    return {float(x), float(y), float(w), float(h)};
}
struct Screen {
    SDL_Renderer *r;
    int w = 0, h = 0;
    std::map<std::pair<std::string, int>, Image> labels;
    explicit Screen(SDL_Renderer *renderer) : r(renderer) {}
    void resize(devilution::Size size) {
        w = size.width;
        h = size.height;
    }
    void color(SDL_Color c) {
        SDL_SetRenderDrawBlendMode(r, SDL_BLENDMODE_BLEND);
        SDL_SetRenderDrawColor(r, c.r, c.g, c.b, c.a);
    }
    void fill(SDL_FRect q, SDL_Color c) {
        color(c);
        SDL_RenderFillRectF(r, &q);
    }
    void line(V a, V b, SDL_Color c) {
        color(c);
        SDL_RenderDrawLineF(r, a.x, a.z, b.x, b.z);
    }
    void label(std::string text, double x, double y, int size, SDL_Color c = ivory, double center = .5,
               double limit = 1e5) {
        auto key = std::make_pair(text, size);
        if (!labels.contains(key)) {
            if (labels.size() > 250)
                labels.clear();
            NSString *string = [NSString stringWithUTF8String:text.c_str()];
            NSFont *font = [NSFont fontWithName:@"Baskerville-SemiBold" size:size * 2]
                               ?: [NSFont systemFontOfSize:size * 2];
            NSDictionary *attributes = @{
                NSFontAttributeName : font,
                NSForegroundColorAttributeName : NSColor.whiteColor,
                NSKernAttributeName : @(size * .063)
            };
            NSSize bounds = [string sizeWithAttributes:attributes];
            NSBitmapImageRep *bitmap =
                [[NSBitmapImageRep alloc] initWithBitmapDataPlanes:nullptr
                                                        pixelsWide:ceil(bounds.width) + 8
                                                        pixelsHigh:ceil(bounds.height) + 8
                                                     bitsPerSample:8
                                                   samplesPerPixel:4
                                                          hasAlpha:YES
                                                          isPlanar:NO
                                                    colorSpaceName:NSDeviceRGBColorSpace
                                                       bytesPerRow:0
                                                      bitsPerPixel:0];
            [NSGraphicsContext saveGraphicsState];
            NSGraphicsContext.currentContext = [NSGraphicsContext graphicsContextWithBitmapImageRep:bitmap];
            [string drawAtPoint:NSMakePoint(4, 4) withAttributes:attributes];
            [NSGraphicsContext restoreGraphicsState];
            labels.emplace(key, Image(r, bitmap.CGImage));
        }
        auto &im = labels.at(key);
        double z = std::min(.5, limit / im.w);
        auto dst = box(x - im.w * z * center, y - im.h * z * .5, im.w * z, im.h * z);
        im.draw(r, box(dst.x + 1, dst.y + 1, dst.w, dst.h), {5, 2, 5, 240});
        im.draw(r, dst, c);
    }
    void diamond(double x, double y, int size, SDL_Color c) {
        color(c);
        for (int k = -size; k <= size; k++) {
            int a = size - abs(k);
            SDL_RenderDrawLineF(r, x - a, y + k, x + a, y + k);
        }
    }
};
struct Camera {
    V center, offset;
    double scale = 1, last = -1;
    int oldMode = -1, oldW = 0, oldH = 0;
    void frame(int w, int h, const Vigil &m, int mode) {
        bool small = w >= 560 && w < 1000 && h < 500;
        double fit = std::min(w / 1672., h / 941.);
        scale = mode == 1 ? std::min(.72, fit) : std::max(mode == 2 ? 1.22 : small ? .72 : 1.05, fit);
        V p = project(m.h.pos), dir = project(m.h.pos + facing(m.h.yaw)) - p;
        V target = mode == 1 ? V{836, 470.5}
                             : p + V{0, -h * .08 / scale} +
                                   dir.unit() * (m.h.phase == "walk" ? std::min(36., w * .06) / scale : 0);
        auto limit = [](double t, double full, double view) {
            return view >= full ? full / 2 : std::clamp(t, view / 2, full - view / 2);
        };
        target = {limit(target.x, 1672, w / scale), limit(target.z, 941, h / scale)};
        double k =
            oldMode != mode || w != oldW || h != oldH || m.time < last ? 1 : 1 - exp(-(m.time - last) / .14);
        center = center + (target - center) * k;
        offset = V{w * .5, h * .5} - center * scale;
        oldMode = mode;
        oldW = w;
        oldH = h;
        last = m.time;
    }
    V screen(V p) const { return offset + p * scale; }
    SDL_FRect rect(V p, double w, double h) const {
        p = screen(p);
        return box(p.x, p.z, w * scale, h * scale);
    }
};
struct Chamber : Screen {
    Image base, west, east, edge, gate, front, halo, shade;
    std::map<std::string, V> origin;
    Atlas hero, enemy;
    Pose heroPose, foePose;
    Camera cam;
    bool armor = false;
    explicit Chamber(Package &p)
        : Screen(p.r), base(p.image("base.png")), west(p.image("west.png")), east(p.image("east.png")),
          edge(p.image("edge.png")), gate(p.image("gate.png")), front(p.image("front.png")),
          halo(p.image("halo.png")), shade(p.image("shade.png")), hero(p, "keeper"), enemy(p, "enemy") {
        p.finishLoading();
        auto input = p.open("layers.txt");
        std::string name;
        int w, h;
        V pos;
        while (input >> name >> pos.x >> pos.z >> w >> h)
            origin[name] = pos;
    }
    void dress(Package &p) {
        hero = Atlas(p, armor ? "keeper" : "mantle");
        p.finishLoading();
        heroPose = {};
        armor = !armor;
    }
    void glow(V p, double radius, double height, int alpha, SDL_Color c = {255, 137, 54, 255}) {
        halo.draw(r, cam.rect(p - V{radius, height}, radius * 2, height * 2),
                  {c.r, c.g, c.b, Uint8(std::clamp(alpha, 0, 255))}, nullptr, SDL_BLENDMODE_ADD);
    }
    // Reuse the alpha of the current pose. Keep the feet at the projected root
    // and let the shadow shorten as the body falls to the flags.
    void castShadow(const Atlas &a, const Frame &f, V feet, V light, double height) {
        const auto &sheet = a.pages.at(f.page);
        const auto rect = f.rect;
        const double unit = 120 / a.pixels;
        const V ray = (feet - light).unit();
        const double length = .72 * height;
        const auto vertex = [&](double x, double y) {
            const double up = (f.pivot.z - y) * unit;
            const V ground =
                feet + V{(x - f.pivot.x) * unit, -.09 * up} + V{ray.x, ray.z * .57} * (up * length);
            const V screen = cam.screen(ground);
            return SDL_Vertex{{float(screen.x), float(screen.z)},
                              {7, 3, 12, Uint8(y == 0 ? 62 : 144)},
                              {float((x + rect.x) / sheet.w), float((y + rect.y) / sheet.h)}};
        };
        const SDL_Vertex v[] = {vertex(0, 0), vertex(rect.w, 0), vertex(rect.w, rect.h), vertex(0, rect.h)};
        constexpr int indices[] = {0, 1, 2, 2, 3, 0};
        SDL_SetTextureBlendMode(sheet.texture.get(), SDL_BLENDMODE_BLEND);
        if (SDL_RenderGeometry(r, sheet.texture.get(), v, 4, indices, 6) < 0)
            throw std::runtime_error(SDL_GetError());
    }
    void compose(const Vigil &m, int mode, bool targeted) {
        cam.frame(w, h, m, mode);
        heroPose.select(hero, m.h, m, false);
        foePose.select(enemy, m.e, m, true);
        V hp = project(m.h.pos), ep = project(m.e.pos);
        auto layer = [&](const Image &im, const char *name, SDL_Color c) {
            im.draw(r, cam.rect(origin.at(name), im.w, im.h), c);
        };
        color({9, 8, 16, 255});
        SDL_RenderClear(r);
        SDL_Color tone = m.lit    ? SDL_Color{248, 247, 247, 255}
                         : m.wide ? SDL_Color{195, 194, 210, 255}
                                  : SDL_Color{120, 131, 157, 255};
        layer(base, "base", tone);
        double pulse = sin(m.time * 3.41) + .55 * sin(m.time * 8.77) + .23 * cos(m.time * 15);
        for (auto p :
             {V{685, 83}, V{1140, 86}, V{1128, 198}, V{652, 196}, V{1500, 197}, V{304, 650}, V{216, 448}}) {
            glow(p, 121, 135, 76 + pulse * 9);
            glow(p, 45, 45, 55 + 15 * pulse);
        }
        glow({917, 74}, 510, 272, m.lit ? 125 : 18);
        if (m.lit) {
            glow({1062, 277}, 621, 441, 82);
            glow({1180, 315}, 130, 60, 175);
        }
        V lamp = hp + (heroPose.frame->lamp - heroPose.frame->pivot) * (120 / hero.pixels);
        double strength = m.h.hp ? 1 : std::clamp(1 - m.h.time / 1.25, 0., 1.);
        glow(hp, m.wide ? 288 : 128, m.wide ? 156 : 76, (112 + pulse * 4) * strength);
        glow({lamp.x, hp.z}, 30, 111, 66 * strength);
        // The floor receives both shadows before either body is drawn.
        // Quantize the width of small ripples, never the lantern position.
        for (int i = 0; i < 18; ++i) {
            const double ripple = sin(i * 37.47 + m.time * 1.7);
            const double width = 5 + 3 * sin(i * 13.17) + 2 * ripple;
            glow({lamp.x + ripple * 3, hp.z + 3.0 * i}, width * 2, 2.7, 95 * strength * (1. - i / 18.));
        }
        auto elevation = [](const Body &body) {
            if (body.phase == "dead")
                return 0.;
            return body.hp ? 1. : std::max(0., 1 - body.time);
        };
        castShadow(hero, *heroPose.frame, hp, {lamp.x, hp.z + 21}, elevation(m.h));
        castShadow(enemy, *foePose.frame, ep, hp, elevation(m.e));
        auto actor = [&](bool foe, bool ghost) {
            auto &atlas = foe ? enemy : hero;
            auto &body = foe ? m.e : m.h;
            auto &pose = foe ? foePose : heroPose;
            auto &f = *pose.frame;
            V pos = foe ? ep : hp;
            double size = 120 / atlas.pixels;
            if (!ghost) {
                shade.draw(r, cam.rect(pos - V{33, 11}, 66, 22), {8, 4, 10, 180});
                if (!body.hp)
                    shade.draw(r, cam.rect(pos - V{54, 23}, 108, 46), {8, 4, 10, 156});
            }
            auto rect = cam.rect(pos - f.pivot * size, f.rect.w * size, f.rect.h * size);
            SDL_Color c = foe ? SDL_Color{181, 195, 217, 255} : SDL_Color{245, 225, 207, 255};
            if (body.phase == "dead")
                c = {135, 124, 147, 232};
            if (body.phase == "hurt")
                c = {255, 124, 99, 255};
            if (ghost)
                c = {215, 220, 244, 164};
            if (foe && !ghost && targeted && body.hp) {
                for (auto delta : {V{1.5, 0}, V{-1.5, 0}, V{0, -1.5}, V{0, 1.5}}) {
                    auto rim = rect;
                    rim.x += delta.x;
                    rim.y += delta.z;
                    atlas.pages.at(f.page).draw(r, rim, {255, 55, 26, 218}, &f.rect, SDL_BLENDMODE_ADD);
                }
            }
            atlas.pages.at(f.page).draw(r, rect, c, &f.rect);
            if (!foe && !ghost)
                glow(lamp, 81, 88, (128 + 7 * pulse) * strength);
            if (foe && body.phase == "windup" && !ghost) {
                // A glint follows the lifted steel. No directional ground effect.
                const double lift = std::clamp((body.time - .14) / .48, 0., 1.);
                glow(pos + (f.tip - f.pivot) * size, 19, 28, int(206 * lift), {255, 188, 113, 255});
            }
            if (body.phase == "strike" && std::abs(body.time - (foe ? .10 : .31)) < .055)
                glow(pos + (f.tip - f.pivot) * size, 33, 33, 159);
        };
        std::array<std::pair<double, int>, 6> order = {
            {{hp.z, 0}, {ep.z, 1}, {450, 2}, {510, 3}, {790, 4}, {424, 5}}};
        std::sort(order.begin(), order.end());
        Image *layers[] = {&west, &east, &gate, &edge};
        for (auto [depth, index] : order) {
            if (index < 2)
                actor(index == 1, false);
            else
                layer(*layers[index - 2], std::array{"west", "east", "gate", "edge"}[index - 2], tone);
        }
        layer(front, "front", tone);
        glow({377, 227}, 126, 153, 86 + 12 * pulse);
        glow({806, 231}, 95, 99, 97 + 12 * pulse);
        glow({832, 697}, 107, 155, 62 + 9 * pulse);
        glow({1530, 552}, 100, 110, 79 + 6 * pulse);
        // Inspect the actual exported alpha at the actor's head and chest.
        // Openings in the railings, folds and chipped edges remain transparent.
        auto hidden = [&](V p) {
            auto overlaps = [&](const Image &image, const char *name) {
                const auto q = p - origin.at(name);
                return image.opaque(q.x, q.z - 48) || image.opaque(q.x, q.z - 92);
            };
            return (p.z < 450 && overlaps(west, "west")) || (p.z < 510 && overlaps(east, "east")) ||
                   (p.z < 790 && overlaps(gate, "gate")) || (p.z < 424 && overlaps(edge, "edge")) ||
                   overlaps(front, "front");
        };
        if (hidden(ep) && m.e.hp)
            actor(true, true);
        const bool obscuredByEnemy = (hp - ep).len() < 72 && m.h.hp && m.e.hp && ep.z > hp.z;
        if (hidden(hp) || obscuredByEnemy)
            actor(false, true);
        if (m.combat.wardEnd > m.time && m.h.hp) {
            glow(hp - V{0, 54}, 68, 95, 72, {249, 204, 121, 255});
            for (int j = 0; j < 12; j++) {
                double t = m.time * 2.2 + j * pi / 6;
                V q = cam.screen(hp + V{38 * cos(t), -39 + 18 * sin(t) + 5 * sin(3 * t)});
                diamond(q.x, q.z, 2, {255, 227, 151, 220});
            }
        }
        if (m.time < m.feedbackUntil) {
            auto q =
                cam.screen((m.feedbackHero ? hp : ep) - V{0, 125 + (m.time - m.feedbackUntil + .46) * 37});
            label(m.feedback, q.x, q.z, 18, brass);
        }
        for (int j = 0; j < 56; j++) {
            V p = cam.screen({419 + fmod(j * 173.16 + sin(m.time * .66 + j) * 14, 1100.),
                              830 - fmod(j * 73.58 + m.time * (9 + j % 12), 772.)});
            fill(box(p.x, p.z, 1.6, 1.6), {255, 207, 133, Uint8(56 + 49 * sin(m.time + j))});
        }
    }
};
} // namespace gv
