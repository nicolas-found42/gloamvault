#include "utils/is_of.hpp"
#include "scene.hpp"
#include "orders.hpp"
#include <chrono>
#include <sys/resource.h>
#include <set>
using namespace gv;
using Clock = std::chrono::steady_clock;
static double now() { return std::chrono::duration<double>(Clock::now().time_since_epoch()).count(); }
static void capture(SDL_Renderer *r, std::string path) {
    int w, h;
    SDL_GetRendererOutputSize(r, &w, &h);
    NSBitmapImageRep *bitmap = [[NSBitmapImageRep alloc] initWithBitmapDataPlanes:nullptr
                                                                       pixelsWide:w
                                                                       pixelsHigh:h
                                                                    bitsPerSample:8
                                                                  samplesPerPixel:4
                                                                         hasAlpha:YES
                                                                         isPlanar:NO
                                                                   colorSpaceName:NSDeviceRGBColorSpace
                                                                      bytesPerRow:w * 4
                                                                     bitsPerPixel:32];
    if (SDL_RenderReadPixels(r, nullptr, SDL_PIXELFORMAT_RGBA32, bitmap.bitmapData, w * 4) != 0)
        throw std::runtime_error(SDL_GetError());
    NSData *png = [bitmap representationUsingType:NSBitmapImageFileTypePNG properties:@{}];
    if (![png writeToFile:[NSString stringWithUTF8String:path.c_str()] atomically:YES])
        throw std::runtime_error("Could not save capture");
}
struct Controls {
    std::set<SDL_Keycode> down;
    Input next;
    Orders orders;
    SDL_FingerID strikeFinger = -1;
    V mouse;

    bool shifter() const { return down.contains(SDLK_LSHIFT) || down.contains(SDLK_RSHIFT); }
    static V floorAt(V p, const Camera &cam) { return unproject((p - cam.offset) * (1 / cam.scale)); }
    bool enemyAt(V p, const Chamber &g, const Vigil &m) const {
        if (!m.e.hp || !g.foePose.frame)
            return false;
        const auto &frame = *g.foePose.frame;
        V local = ((p - g.cam.offset) * (1 / g.cam.scale) - project(m.e.pos)) * (g.enemy.pixels / 120) +
                  frame.pivot;
        const devilution::Rectangle bounds{{0, 0}, {frame.rect.w, frame.rect.h}};
        const auto &page = g.enemy.pages.at(frame.page);
        for (int y = -4; y <= 4; y += 2)
            for (int x = -4; x <= 4; x += 2) {
                int dx = int(local.x) + x, dy = int(local.z) + y;
                if (bounds.contains(dx, dy) && page.opaque(dx + frame.rect.x, dy + frame.rect.y))
                    return true;
            }
        return false;
    }
    SDL_FingerID stick = -1;
    V origin, analog;
    int mode = 0;
    bool pause = false, focus = true, exit = false, touch = false, change = false, reset = false;
    void clear() {
        down.clear();
        next = {};
        stick = strikeFinger = -1;
        analog = {};
        orders.clear();
    }
    void key(SDL_Keycode code) {
        if (code == SDLK_ESCAPE || code == SDLK_p) {
            pause = !pause;
            clear();
            return;
        }
        if (code == SDLK_r) {
            reset = true;
            return;
        }
        if (pause || !focus)
            return;
        down.insert(code);
        if (code == SDLK_SPACE)
            next.attack = true;
        if (code == SDLK_LCTRL || code == SDLK_RCTRL)
            next.dodge = true;
        if (code == SDLK_q)
            next.cast = true;
        if (code == SDLK_e)
            next.use = true;
        if (code == SDLK_l)
            next.light = true;
        if (code == SDLK_c)
            mode = (mode + 1) % 3;
        if (code == SDLK_TAB)
            change = true;
    }
    Input take(const Vigil &m, const Court &court) {
        auto held = [&](auto a, auto b) { return int(down.contains(a) || down.contains(b)); };
        V d{double(held(SDLK_d, SDLK_RIGHT) - held(SDLK_a, SDLK_LEFT)),
            double(held(SDLK_s, SDLK_DOWN) - held(SDLK_w, SDLK_UP))};
        auto input = next;
        next = {};
        input.move = fromScreen(d + analog);
        if ((strikeFinger != -1 || down.contains(SDLK_SPACE)) && m.h.free())
            input.attack = true;
        if (shifter() && input.move.len() > .03) {
            if (input.attack)
                input.aim = input.move.yaw();
            if (!input.dodge)
                input.move = {};
        }
        orders.apply(input, m, court);
        return input;
    }
    void event(const SDL_Event &e, devilution::Size s, const Chamber &g, const Vigil &m) {
        if (e.type == SDL_QUIT)
            exit = true;
        if (e.type == SDL_WINDOWEVENT) {
            if (IsAnyOf(e.window.event, SDL_WINDOWEVENT_FOCUS_LOST, SDL_WINDOWEVENT_MINIMIZED)) {
                focus = false;
                clear();
            }
            if (e.window.event == SDL_WINDOWEVENT_FOCUS_GAINED) {
                focus = true;
                clear();
            }
            if (e.window.event == SDL_WINDOWEVENT_SIZE_CHANGED)
                clear();
        }
        if (e.type == SDL_KEYDOWN && !e.key.repeat)
            key(e.key.keysym.sym);
        if (e.type == SDL_KEYUP)
            down.erase(e.key.keysym.sym);
        if (e.type == SDL_MOUSEBUTTONUP && e.button.button == SDL_BUTTON_LEFT)
            orders.release();
        if (e.type == SDL_MOUSEMOTION) {
            mouse = {double(e.motion.x), double(e.motion.y)};

            orders.update(floorAt(mouse, g.cam));
        }
        if (e.type == SDL_FINGERUP && strikeFinger == e.tfinger.fingerId)
            strikeFinger = -1;
        if (e.type == SDL_FINGERUP && stick == e.tfinger.fingerId) {
            stick = -1;
            analog = {};
        }
        if (e.type == SDL_FINGERMOTION && stick == e.tfinger.fingerId) {
            V d = V{e.tfinger.x * s.width, e.tfinger.y * s.height} - origin;
            analog = d.unit() * sqrt(std::clamp((d.len() / 48 - .08) / .92, 0., 1.));
        }
        if (e.type != SDL_MOUSEBUTTONDOWN && e.type != SDL_FINGERDOWN)
            return;
        bool finger = e.type == SDL_FINGERDOWN;
        if (finger)
            touch = true;
        V p = finger ? V{e.tfinger.x * s.width, e.tfinger.y * s.height}
                     : V{double(e.button.x), double(e.button.y)};
        if (p.z < 65 && p.x > s.width - 68) {
            key(SDLK_ESCAPE);
            return;
        }
        if (pause) {
            key(SDLK_ESCAPE);
            return;
        }
        if (p.z < 65 && p.x > s.width - 148 && (s.width >= 690 || !m.awake || !m.e.hp)) {
            key(SDLK_c);
            return;
        }
        if (finger) {
            if (p.z < 65) {
                key(SDLK_l);
                return;
            }
            if (p.x > s.width - 160 && p.z > s.height - 75) {
                if (p.x > s.width - 82) {
                    strikeFinger = e.tfinger.fingerId;
                    next.attack = true;
                } else
                    next.dodge = true;
                return;
            }
            if (p.x > s.width - 160 && p.x <= s.width - 82 && p.z > s.height - 130) {
                next.cast = true;
                return;
            }
            if (p.x > s.width - 82 && p.z > s.height - 130) {
                if (m.lit || m.lost)
                    reset = true;
                else
                    next.use = true;
                return;
            }
            if (p.x <= s.width * .62 && stick == -1) {
                origin = p;
                stick = e.tfinger.fingerId;
                analog = {};
            }
        } else if (e.button.button == SDL_BUTTON_RIGHT)
            next.cast = true;
        else if (e.button.button == SDL_BUTTON_LEFT) {
            if (m.lost) {
                reset = true;
                return;
            }
            mouse = p;
            const bool hovered = enemyAt(p, g, m);
            V goal = floorAt(p, g.cam);
            V altar = g.cam.screen({912, 151});
            const bool sanctuary = !m.lit && m.won && ((goal - V{4, -3.85714285714}).len() < .64 ||
                                             (std::abs(altar.x - p.x) < 359 * g.cam.scale &&
                                              std::abs(altar.z - p.z) < 103 * g.cam.scale));
            if (shifter())
                orders.press(Orders::Stand, hovered ? m.e.pos : goal);
            else if (hovered)
                orders.press(Orders::Hunt, m.e.pos);
            else
                orders.press(sanctuary ? Orders::Altar : Orders::Walk, goal);
        }
    }
};
static void hud(Screen &g, const Vigil &m, const Controls &control) {
    int w = g.w, h = g.h;
    bool small = w < 690, shortView = h < 470;
    auto panel = [&](int x, int y, int width, std::string text) {
        g.fill(box(x, y, width, 36), ink);
        g.line({double(x), double(y)}, {double(x + width), double(y)}, {198, 147, 87, 170});
        g.label(text, x + width * .5, y + 18, 15, ivory, .5, width - 6);
    };
    auto meter = [&](int x, std::string name, int hp, SDL_Color c) {
        g.fill(box(x, 13, small ? 119 : 163, 47), ink);
        g.label(name, x + 11, 28, small ? 14 : 16, ivory, 0, small ? 104 : 143);
        int length = small ? 31 : 45;
        for (int j = 0; j < 3; j++)
            g.fill(box(x + 11 + j * (length + 3), 43, length, 5), j < hp ? c : SDL_Color{73, 57, 58, 255});
    };
    meter(13, m.wide ? "Keeper" : "Keeper · Veiled", m.h.hp, {255, 180, 79, 255});
    if (m.awake && m.e.hp)
        meter(small ? 136 : w / 2 - 81, "Ash revenant", m.e.hp, {231, 103, 81, 255});
    panel(w - 58, 14, 44, control.pause ? "Play" : "II");
    if (!small || !m.awake || !m.e.hp)
        panel(w - 147, 14, 81, std::array{"Follow", "Overview", "Close"}[control.mode]);
    if (!small && !m.awake) {
        g.label("T H E   B R O K E N   V I G I L", w * .5, 32, 19, ivory);
        g.diamond(w * .5, 55, 4, brass);
    }
    std::string message;
    if (m.lit)
        message = "The vigil answers. For a moment, the chapel is a refuge.";
    else if (m.lost)
        message = control.touch ? "Your flame is spent. Tap Retry." : "Your flame is spent. Click to return.";
    else if (m.won)
        message = (m.h.pos - V{4, -3.857142857}).len() <= .55 ? "E   Restore the vigil"
                                                              : "Carry the light to the candle altar.";
    else if (!m.e.hp)
        message = "The last watch ends.";

    else if (!m.awake)
        message = "Cross the court and rekindle the altar.";
    if (control.touch) {
        panel(w - 80, h - 65, 68, "Strike");
        panel(w - 155, h - 65, 68, "Dodge");
        panel(w - 80, h - 119, 68, m.lost || m.lit ? "Retry" : "Use");
        panel(w - 155, h - 119, 68,
              m.combat.ready > m.time ? std::to_string(int(ceil(m.combat.ready - m.time))) + "s" : "Ward");
        V o = control.stick == -1 ? V{68., h - 75.} : control.origin;
        g.diamond(o.x, o.z, 35, {20, 17, 20, 130});
        auto p = o + control.analog * 30;
        g.diamond(p.x, p.z, 12, brass);
    }
    if (!message.empty()) {
        int len = std::min(w - 24, int(message.size() * 8.8) + 32);
        int cy = control.touch ? (shortView ? 83 : h - 150) : h - (small ? 73 : 68);
        g.fill(box((w - len) * .5, cy - 18, len, 36), {13, 9, 16, 210});
        g.label(message, w * .5, cy, 17, ivory, .5, len - 12);
    }
    if (!control.touch) {
        g.fill(box(0, h - 37, w, 37), {12, 9, 17, 225});
        g.label(small ? "Click · Walk or attack     Shift · Hold ground     Right click · Ward"
                      : "Click   Move or attack       Shift + click   Stand ground       Right click   Wick "
                        "Ward       Ctrl   Dodge       L   Lantern       Esc   Menu",
                w * .5, h - 19, 15, brass, .5, w - 20);
    }
    if (!control.touch) {
        const std::string status =
            m.combat.wardEnd > m.time ? "Wick Ward  ·  Lit"
            : m.combat.ready > m.time
                ? "Wick Ward  ·  " + std::to_string(int(ceil(m.combat.ready - m.time))) + "s"
                : "Wick Ward";
        g.label(status, 24, 77, 16, brass, 0);
    }
    if (control.pause || !control.focus) {
        g.fill(box(0, 0, w, h), {9, 7, 14, 175});
        g.label("The vigil waits", w * .5, h * .48, 33);
        g.label("WASD   Move     Space   Strike     Ctrl   Dodge     Q   Ward", w * .5, h * .48 + 40, 17,
                ivory, .5, w - 30);
        g.label("Tab   Armor     E   Use     C   View     R   Restart", w * .5, h * .48 + 65, 17, ivory, .5,
                w - 30);
        g.label("Esc or tap to resume", w * .5, h * .48 + 99, 17, brass);
    }
}
struct Playback {
    std::ifstream stream;
    int n = 0;
    explicit Playback(std::string path) : stream(path) {
        if (!path.empty() && !stream)
            throw std::runtime_error("Missing input recording");
    }
    bool take(Input &i) {
        if (!(stream >> i.move.x >> i.move.z >> i.attack >> i.dodge >> i.use >> i.light))
            return false;
        std::string ignored;
        std::getline(stream, ignored);
        n++;
        return true;
    }
};
static void report(std::vector<double> values, const char *name) {
    if (values.empty())
        return;
    std::sort(values.begin(), values.end());
    std::cout << name << " ms n=" << values.size() << " median=" << values[values.size() / 2]
              << " p95=" << values[values.size() * 95 / 100] << " p99=" << values[values.size() * 99 / 100]
              << " max=" << values.back() << '\n';
}
static int run(int argc, char **argv) {
    double boot = now();
    devilution::Size size{0, 0};
    bool hidden = false, fast = false, record = false;
    std::string trace, folder, commands;
    int frames = 0, repeat = 1, sample = 0;
    Controls ctl;
    for (int i = 1; i < argc; i++) {
        std::string arg = argv[i];
        auto val = [&]() {
            if (++i >= argc)
                throw std::runtime_error("Missing argument for " + arg);
            return std::string(argv[i]);
        };
        if (arg == "--hidden")
            hidden = true;
        if (arg == "--fast")
            fast = true;
        if (arg == "--repeat")
            repeat = stoi(val());
        if (arg == "--sample") {
            sample = stoi(val());
            if (sample < 1)
                throw std::runtime_error("Sample interval must be positive");
        }
        if (arg == "--record")
            record = true;
        if (arg == "--commands")
            commands = val();
        if (arg == "--touch")
            ctl.touch = true;
        if (arg == "--trace")
            trace = val();
        if (arg == "--capture")
            folder = val();
        if (arg == "--frames")
            frames = stoi(val());
        if (arg == "--size") {
            size.width = stoi(val());
            size.height = stoi(val());
        }
        if (arg == "--camera")
            ctl.mode = std::clamp(stoi(val()), 0, 2);
        if (arg == "--mantle")
            ctl.change = true;
    }
    std::ifstream script(commands);
    int eventTick = -1;
    if (!commands.empty() &&
        (!(script >> eventTick) || eventTick < 0 || !fast || frames <= 0 || !trace.empty()))
        throw std::runtime_error("Use --fast, --frames and a valid SDL event recording");
    if (repeat < 1 || (repeat != 1 && trace.empty()))
        throw std::runtime_error("--repeat requires a positive count and --trace");
    Playback replay(trace);
    Display d;
    d.SpawnWindow("Gloamvault — The Broken Vigil", size, hidden);
    if (fast)
        SDL_RenderSetVSync(d.renderer, 0);
    Package pkg(d.renderer);
    auto file = pkg.open("court.txt");
    Court court(file);
    Chamber g(pkg);
    Vigil m;
    auto seed = [&] {
        uint32_t value = trace.empty() && commands.empty() ? std::random_device{}() : 35177u;
        m.combat.dice = devilution::DiabloGenerator(value);
        m.combat.mantle = g.armor;
        std::clog << "Encounter seed " << value << "\n";
    };
    seed();
    if (!folder.empty())
        std::filesystem::create_directories(folder);
    SDL_RendererInfo info;
    SDL_GetRendererInfo(d.renderer, &info);
    std::cout << "renderer " << info.name << " drawable " << d.drawable.width << "x" << d.drawable.height
              << " logical " << d.windowSize.width << "x" << d.windowSize.height
              << " assets_ms=" << 1000 * (now() - boot) << " atlas_bytes=" << g.hero.bytes + g.enemy.bytes
              << std::endl;
    std::vector<double> intervals, draw, sim;
    double previous = now(), acc = 0;
    int count = 0;
    while (!ctl.exit) {
        @autoreleasepool {
            SDL_Event event;
            while (eventTick == count) {
                std::string op;
                int x, y;
                if (!(script >> op >> x >> y))
                    throw std::runtime_error("Incomplete mouse event");
                if (op != "up" && op != "down" && op != "right")
                    throw std::runtime_error("Unknown pointer command");
                SDL_Event mouse{};
                mouse.type = op == "up" ? SDL_MOUSEBUTTONUP : SDL_MOUSEBUTTONDOWN;
                mouse.button.button = op == "right" ? SDL_BUTTON_RIGHT : SDL_BUTTON_LEFT;
                SDL_RenderLogicalToWindow(d.renderer, x, y, &mouse.button.x, &mouse.button.y);
                if (SDL_PushEvent(&mouse) != 1)
                    throw std::runtime_error("Cannot queue pointer");
                if (!(script >> eventTick))
                    eventTick = -1;
                else if (eventTick < count)
                    throw std::runtime_error("Out of order pointer events");
            }
            while (d.FetchMessage(event)) {
                ctl.event(event, d.windowSize, g, m);
                if (event.type == SDL_WINDOWEVENT && event.window.event == SDL_WINDOWEVENT_FOCUS_LOST)
                    m.pending = Vigil::None;
            }
            if (!trace.empty() || hidden)
                ctl.focus = true;
            if (ctl.reset) {
                m = {};
                seed();
                g.heroPose = {};
                g.foePose = {};
                g.cam = {};
                ctl.clear();
                ctl.pause = ctl.reset = false;
                acc = 0;
                previous = now();
            }
            if (ctl.change) {
                if (!m.awake) {
                    g.dress(pkg);
                    m.combat.mantle = g.armor;
                }
                ctl.change = false;
                previous = now();
            }
            double start = now(), elapsed = start - previous;
            previous = start;
            if (count > 4)
                intervals.push_back(elapsed * 1000);
            bool paused = ctl.pause || !ctl.focus;
            if (paused) {
                acc = 0;
                m.pending = Vigil::None;
            } else
                acc += fast ? tick : std::min(.25, elapsed);
            std::string events;
            while (acc + 1e-10 >= tick) {
                Input input = ctl.take(m, court);
                if (!trace.empty() && !replay.take(input)) {
                    if (!replay.stream.eof() || !replay.n)
                        throw std::runtime_error("Invalid input recording");
                    if (--repeat == 0) {
                        ctl.exit = true;
                    } else {
                        std::clog << "Finished at tick " << replay.n << ", restored=" << m.lit
                                  << ", lost=" << m.lost << ", seconds=" << now() - boot << '\n';
                        replay.stream.clear();
                        replay.stream.seekg(0);
                        ctl.reset = true;
                    }
                    break;
                }
                m.step(court, input);
                acc = std::max(0., acc - tick);
                if (!m.events.empty()) {
                    events += m.events;
                    std::clog << m.time << ' ' << m.events << '\n';
                }
            }
            double t = now();
            sim.push_back(1000 * (t - start));
            g.resize(d.windowSize);
            g.compose(m, ctl.mode, ctl.orders.kind == Orders::Hunt || ctl.enemyAt(ctl.mouse, g, m));
            hud(g, m, ctl);
            draw.push_back(1000 * (now() - t));
            if (!folder.empty() &&
                (record || count == 0 || (sample && count % sample == 0) || !events.empty() || count + 1 == frames || ctl.exit))
                capture(d.renderer, folder + "/" + std::to_string(count) + ".png");
            SDL_RenderPresent(d.renderer);
            if (++count == frames)
                break;
            if (!fast && now() - start < .001)
                SDL_Delay(1);
            if (paused)
                SDL_Delay(24);
        }
    }
    report(intervals, "interval");
    report(sim, "simulation");
    report(draw, "draw");
    rusage usage{};
    getrusage(RUSAGE_SELF, &usage);
    std::cout << "elapsed_seconds=" << now() - boot << " peak_bytes=" << usage.ru_maxrss << " ticks=" << replay.n << " restored=" << m.lit
              << " lost=" << m.lost << std::endl;
    if (!commands.empty() && eventTick != -1)
        throw std::runtime_error("Incomplete recording playback");
    return 0;
}
int main(int argc, char **argv) {
    @autoreleasepool {
        try {
            return run(argc, argv);
        } catch (const std::exception &ex) {
            std::cerr << "Gloamvault: " << ex.what() << "\n";
            if (argc == 1)
                SDL_ShowSimpleMessageBox(SDL_MESSAGEBOX_ERROR, "Gloamvault could not open the vault",
                                         ex.what(), nullptr);
            return 1;
        }
    }
}
